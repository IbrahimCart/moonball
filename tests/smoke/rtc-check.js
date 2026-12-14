// Electron smoke script for multiplayer by code (WebRTC). In one window: the game hosts a 2v2 (code
// only, no WiFi server needed), and a second link plays the guest by hand: it pastes the invite, the
// host pastes its reply, then it says hello, takes a seat, gets the start, and holds "forward" for 2 s
// with input messages like a real guest. Reports the code lengths, what the guest received and where
// its player went on the host. STREETBALL_SMOKE_WAIT=16000.
(async () => {
  const g = window.__streetball;
  const L = g.lan;
  const { makeRtcGuest } = await import('./src/rtcLink.js');
  const { makeInputSender, decodeSnapshot } = await import('./src/sim/netCodec.js');
  document.getElementById('menu').classList.remove('on');
  L.open();
  await L.debug.host();
  const got = { welcome: 0, lobby: 0, start: 0, snaps: 0, hud: 0 };
  let players = 0;
  let mine = -1;
  let last = null;
  const guest = makeRtcGuest((kind, data) => {
    if (kind === 'status' && data.kind === 'connected') guest.send({ t: 'hello', name: 'Web friend' });
    if (kind !== 'msg') return;
    const m = data.msg;
    if (m.t === 'welcome') got.welcome++;
    if (m.t === 'lobby') got.lobby++;
    if (m.t === 'h') got.hud++;
    if (m.t === 'start') {
      got.start++;
      players = m.players.length;
      mine = m.players.findIndex((p) => p.name === 'Web friend');
    }
    if (m.t === 's') {
      got.snaps++;
      last = decodeSnapshot(m, players);
    }
  });
  const invite = await L.debug.rtcHost.invite();
  const reply = await guest.answer(invite);
  await L.debug.rtcHost.accept(reply);
  const t0 = performance.now();
  while (!got.lobby && performance.now() - t0 < 5000) await new Promise((r) => setTimeout(r, 100));
  const seats = L.debug.lobby.seats.map((s) => s.name || 'AI').join(', ');
  L.debug.start();
  await new Promise((r) => setTimeout(r, 1500));
  const send = makeInputSender();
  const at = () => (last && mine >= 0 ? `${last.players[mine].x.toFixed(1)}, ${last.players[mine].z.toFixed(1)}` : '?');
  const before = at();
  const runIv = setInterval(() => guest.send(send({ forward: 1, right: 0 }, 0, false)), 16);
  await new Promise((r) => setTimeout(r, 2000));
  clearInterval(runIv);
  const stopIv = setInterval(() => guest.send(send({ forward: 0, right: 0 }, 0, false)), 16);
  await new Promise((r) => setTimeout(r, 500));
  clearInterval(stopIv);
  const host = g.team.players.find((x) => x.human);
  document.getElementById('info').textContent =
    `codes ${invite.length}/${reply.length} chars | seats ${seats} | guest got welcome ${got.welcome}, lobby ${got.lobby}, start ${got.start} (${players} players, me #${mine}), snapshots ${got.snaps}, hud ${got.hud} | guest player ${before} -> ${at()} | host sees ${host ? `${host.name} at ${host.p.pos.x.toFixed(1)}, ${host.p.pos.z.toFixed(1)}` : 'none'}`;
})();
1;
