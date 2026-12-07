// Electron smoke script for pause / resume: start a 3v3, give your team 5 points, press Esc
// (pauses: menu with Resume), wait, press Esc again (resumes). Checks the score, the shot clock
// and the mode survive, and that the clock didn't run while paused. Then a finished game: no Resume.
// Writes into #info. Run with STREETBALL_SMOKE_WAIT=6000.
(() => {
  const g = window.__streetball;
  const log = [];
  const key = (code) => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code }));
    setTimeout(() => window.dispatchEvent(new KeyboardEvent('keyup', { code })), 40);
  };
  const resumeBtn = document.querySelector('#menu button[data-action="resume"]');
  const menuOn = () => document.getElementById('menu').classList.contains('on');
  g.startMode('3v3');
  const t = g.team;
  t.game.score[0] = 5;
  setTimeout(() => {
    key('Escape');
    setTimeout(() => {
      const clockAtPause = t.game.clock;
      log.push(`paused: mode=${g.mode} menu=${menuOn()} resume shown=${!resumeBtn.hidden} selected=${resumeBtn.classList.contains('sel')}`);
      setTimeout(() => {
        const clockLater = t.game.clock;
        key('Escape');
        setTimeout(() => {
          log.push(`resumed: mode=${g.mode} menu=${menuOn()} score=${t.game.score.join('-')} same game=${g.team === t} clock frozen while paused=${clockLater === clockAtPause}`);
          // a finished game: back to the menu without Resume
          t.game.winner = 0;
          g.openMenu({ over: true });
          log.push(`after a finished game: resume shown=${!resumeBtn.hidden}`);
          document.getElementById('info').textContent = log.join('; ');
        }, 200);
      }, 1500);
    }, 200);
  }, 1500);
  return 1;
})();
