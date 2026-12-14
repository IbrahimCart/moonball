// Electron smoke script, multiplayer guest (see lan-host.js). Joins 127.0.0.1, waits for the game,
// then runs forward for 2 s and shoots, and reports where its player is (as the host sends it).
(() => {
  const g = window.__streetball;
  const L = g.lan;
  L.debug.join('127.0.0.1');
  const log = [];
  const iv = setInterval(() => {
    if (!L.isGuest || !L.me || log.length) return;
    clearInterval(iv);
    setTimeout(() => {
      const me = L.me;
      log.push(`start ${me.pos.x.toFixed(2)}, ${me.pos.z.toFixed(2)}`);
      g.input.active = true;
      g.input.forward = 1;
      setTimeout(() => {
        g.input.forward = 0;
        log.push(`after run ${me.pos.x.toFixed(2)}, ${me.pos.z.toFixed(2)}`);
      }, 2000);
    }, 2500);
  }, 100);
  setTimeout(() => {
    const txt = (id) => document.getElementById(id).innerText.replace(/\s+/g, ' ').trim();
    document.getElementById('info').textContent = `guest: playing ${L.isGuest}, ${log.join(' -> ')} | box: ${txt('teambox')} | stats: ${txt('score')}`;
  }, 9500);
  return 1;
})();
