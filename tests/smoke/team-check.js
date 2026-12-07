// Electron smoke script for team games: start a 3v3 (or 2v2 with window.__teamMode = '2v2'), pass to
// a teammate, then let the AI play on its own for a while (you stand still) and record what happened:
// possessions, shots, baskets, the score, and whether the ball ever ended up with two holders.
// Writes results into #info. Not a unit test. Run with STREETBALL_SMOKE_WAIT=25000.
(() => {
  const g = window.__streetball;
  g.startMode(window.__teamMode || '3v3');
  const inp = g.input;
  inp.active = true; // you stand still; scripted input only
  const t = g.team;
  const log = [];
  let holderChanges = 0;
  let lastHolder = null;
  let twoHolders = 0;
  let shots = 0;
  let wasCharging = new Set();
  const iv = setInterval(() => {
    const holders = t.players.filter((x) => x.p.hasBall);
    if (holders.length > 1) twoHolders++;
    const h = holders[0] || null;
    if (h && h !== lastHolder) {
      holderChanges++;
      lastHolder = h;
    }
    for (const x of t.players) {
      if (x.p.charging && !wasCharging.has(x)) shots++;
      if (x.p.charging) wasCharging.add(x);
      else wasCharging.delete(x);
    }
  }, 20);
  // after the check, pass to a teammate
  setTimeout(() => {
    log.push(`start: you have ball=${g.player.hasBall}, players=${t.players.length}`);
    inp.pass = true;
  }, 1200);
  setTimeout(() => (inp.pass = false), 1240);
  setTimeout(() => {
    const h = t.holder;
    log.push(`after pass: holder=${h ? h.name : 'none (in the air)'} tips=${t.counts.tips.join('/')} steals=${t.counts.steals.join('/')}`);
  }, 2600);
  setTimeout(() => {
    clearInterval(iv);
    const s = t.game.score;
    log.push(`after ~22 s: score ${s[0]}-${s[1]}, offense=${t.game.offense}, needsClear=${t.game.needsClear}, holder changes=${holderChanges}, shots started=${shots}, two-holder frames=${twoHolders}`);
    document.getElementById('info').textContent = log.join('; ');
  }, 23500);
  return 1;
})();
