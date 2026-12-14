// Electron smoke script, multiplayer host. Run together with lan-guest.js in a second app (see
// LOG.md): STREETBALL_SMOKE_ID=host STREETBALL_LAN_LOOPBACK=1 (hosts on 127.0.0.1 only, so no firewall
// prompt) STREETBALL_SMOKE_WAIT=16000. Hosts a 2v2, starts when a guest has joined, and reports where
// the guest's player is after the guest has run forward.
(() => {
  const g = window.__streetball;
  const L = g.lan;
  L.debug.host();
  let startedAt = 0;
  const iv = setInterval(() => {
    if (L.debug.clients > 0 && !L.playing && !startedAt) {
      startedAt = performance.now();
      setTimeout(() => L.debug.start(), 600);
    }
  }, 200);
  // (the guest app runs about 10 s after the host's script: sample while it's connected)
  const seen = [];
  const sample = setInterval(() => {
    const r = g.team && g.team.players.find((x) => x.human);
    if (r) seen.push(`${r.p.pos.x.toFixed(1)},${r.p.pos.z.toFixed(1)}`);
  }, 1000);
  setTimeout(() => {
    clearInterval(iv);
    clearInterval(sample);
    const t = g.team;
    const rem = t && t.players.find((x) => x.human);
    const txt = (id) => document.getElementById(id).innerText.replace(/\s+/g, ' ').trim();
    document.getElementById('info').textContent =
      `host: playing ${L.playing}, ${t ? t.players.length : 0} players, remote over time [${seen.join(' ')}], now ${rem ? `${rem.name} (team ${rem.team}, slot ${rem.slot}) at ${rem.p.pos.x.toFixed(2)}, ${rem.p.pos.z.toFixed(2)}` : 'none'} | seats ${L.debug.lobby ? L.debug.lobby.seats.map((s) => s.name || 'AI').join(', ') : '-'} | box: ${txt('teambox')}`;
  }, 15500);
  return 1;
})();
