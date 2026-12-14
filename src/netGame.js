// Same-WiFi multiplayer, the page side: the Multiplayer screen (host, find and join games), the lobby
// (who plays which seat; empty seats are AI), and the game itself.
//
// The host's PC runs the whole game (team.js) as usual; each person on another PC controls one
// player. Guests send their controls every frame and draw the game from the host's snapshots
// (sim/netCodec.js). Score box, calls, shot feedback, the whistle and the crowd are sent along.
// Two ways to connect, usable together in one game:
// - the Windows app: a game server in the Electron main process (net-main.js, through
//   window.streetball.net) that other apps on the WiFi find on their own or join by address;
// - copy-paste codes (src/rtcLink.js, a direct browser-to-browser link): the web version, and the app
//   too, so app and web players can play together.
import { makePlayer } from './player.js';
import { HOME_COLOURS, AWAY_COLOURS } from './team.js';
import { lineup } from './sim/roles.js';
import { makeRtcHost, makeRtcGuest, looksLikeCode } from './rtcLink.js';
import { cleanName, makeInputSender, makeInputReader, encodeSnapshot, decodeSnapshot } from './sim/netCodec.js';

const SNAP_EVERY = 1 / 60; // seconds between snapshots
const HUD_CALLS = ['setTeamScore', 'possession', 'shotFeedback', 'shotResult', 'setShotClock', 'flash'];

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

/**
 * @param o.scene, o.hud, o.sound, o.crowd
 * @param o.settings       (gameplay.name is your name)
 * @param o.saveSettings
 * @param o.startHostGame  (mode, youSlot, {humans, remoteInput, tell, youName}) -> starts the game here
 * @param o.startGuestView (mode) -> sets up the court for a game drawn from the host
 * @param o.endGame        () back to the menu (the game ended or you left)
 * @param o.onBack         () the Multiplayer screen was closed
 */
export function makeNetGame({ scene, hud, sound, crowd, settings, saveSettings, startHostGame, startGuestView, endGame, onBack }) {
  const api = window.streetball?.net || null;
  const root = document.getElementById('lan');
  const homeView = root.querySelector('.home');
  const lobbyView = root.querySelector('.lobby');
  const nameIn = root.querySelector('input.name');
  const addrIn = root.querySelector('input.addr');
  const foundList = root.querySelector('.found');
  const statusEl = root.querySelector('.status');
  const lobbyTitle = root.querySelector('.lobby h2');
  const lobbyAddr = root.querySelector('.lobby .addr-line');
  const seatsEl = root.querySelector('.seats');
  const startBtn = root.querySelector('button.start');
  const modeBtns = [...root.querySelectorAll('button[data-lanmode]')];
  const inviteIn = root.querySelector('textarea.invite-in');
  const replyOut = root.querySelector('textarea.reply-out');
  const replyBox = root.querySelector('.reply-box');
  const inviteOut = root.querySelector('textarea.invite-out');
  const inviteBox = root.querySelector('.invite-box');
  const replyIn = root.querySelector('textarea.reply-in');
  // links by code (both the app and the web version) next to the app's WiFi server
  const RTC_FIRST = 1001; // ids of players who joined by code
  const rtcHost = makeRtcHost((kind, data) => onNet(kind, data), RTC_FIRST);
  const rtcGuest = makeRtcGuest((kind, data) => onNet(kind, data));
  let guestVia = null; // 'wifi' | 'code'
  const sendTo = (id, msg) => (id >= RTC_FIRST ? rtcHost.send(id, msg) : api?.send(id, msg));
  const sendAll = (msg) => {
    api?.send('all', msg);
    rtcHost.sendAll(msg);
  };
  const sendHost = (msg) => (guestVia === 'code' ? rtcGuest.send(msg) : api?.send(0, msg));

  let role = null; // null | 'host' | 'guest'
  let mode = '2v2';
  let lobby = null; // {mode, hostName, seats: [{team, slot, id, name}]} (id 0 = host)
  const clients = new Map(); // host: id -> {name, reader}
  let myId = 0; // guest: my id from the host
  let playing = false;
  let game = null; // host: the running team game; guest: the view {players, me, snap}
  let snapT = 0;
  let sendInput = null;
  let hostAddresses = [];
  const found = new Map(); // address -> {name, mode, open, at}

  const status = (text, tone = '') => {
    statusEl.textContent = text;
    statusEl.className = `status ${tone}`;
  };
  nameIn.value = settings.gameplay.name || '';
  nameIn.addEventListener('change', () => {
    settings.gameplay.name = cleanName(nameIn.value);
    nameIn.value = settings.gameplay.name;
    saveSettings(settings);
  });
  const myName = () => cleanName(nameIn.value) || (role === 'host' ? 'Host' : 'Guest');

  // ---------- screens ----------
  function show(view) {
    root.classList.add('on');
    homeView.hidden = view !== 'home';
    lobbyView.hidden = view !== 'lobby';
  }
  function open() {
    show('home');
    replyBox.hidden = true;
    inviteIn.value = '';
    // the web version can't find games or host a server: it plays by codes
    root.querySelectorAll('.wifi').forEach((x) => (x.hidden = !api));
    if (!api) {
      status('');
      return;
    }
    status('Looking for games on your WiFi…');
    found.clear();
    paintFound();
    api.find(true);
  }
  function close() {
    root.classList.remove('on');
    api?.find(false);
  }

  function paintFound() {
    foundList.replaceChildren();
    const now = performance.now();
    for (const [addr, g] of found) if (now - g.at > 5000) found.delete(addr);
    if (!found.size) foundList.append(el('p', 'none', 'No games found yet. Ask a friend to host, or type their address below.'));
    for (const [addr, g] of found) {
      const b = el('button', 'game');
      b.type = 'button';
      b.append(el('b', '', `${g.name}'s ${g.mode}`), el('small', '', `${addr} · ${g.open} open seat${g.open === 1 ? '' : 's'}`));
      b.addEventListener('click', () => join(addr));
      foundList.append(b);
    }
  }

  // ---------- host ----------
  async function host() {
    role = 'host';
    hostAddresses = [];
    if (api) {
      // the app: a game server other apps on the WiFi can find (players can also join by code)
      status('Starting the game server…');
      const r = await api.host(myName(), mode);
      if (!r?.ok) {
        role = null;
        return;
      }
      api.find(false);
      hostAddresses = r.addresses || [];
    }
    lobby = { mode, hostName: myName(), seats: seatsFor(mode) };
    lobby.seats[0].id = 0;
    lobby.seats[0].name = myName();
    status('');
    paintLobby();
    show('lobby');
    shareLobby();
  }
  function seatsFor(m) {
    const n = m === '3v3' ? 3 : 2;
    const seats = [];
    for (const team of [0, 1]) for (let slot = 0; slot < n; slot++) seats.push({ team, slot, id: null, name: '' });
    return seats;
  }
  function shareLobby() {
    if (role !== 'host') return;
    const open = lobby.seats.filter((s) => s.id == null).length;
    api?.setInfo({ open, mode: lobby.mode });
    sendAll({ t: 'lobby', lobby, playing });
    paintLobby();
  }
  function setMode(m) {
    if (role !== 'host' || playing) return;
    mode = m;
    const old = lobby.seats;
    lobby.mode = m;
    lobby.seats = seatsFor(m);
    // keep everyone who still has a seat; the others go to a free one
    const people = old.filter((s) => s.id != null);
    for (const p of people) {
      const same = lobby.seats.find((s) => s.team === p.team && s.slot === p.slot && s.id == null);
      const any = lobby.seats.find((s) => s.id == null && (p.id !== 0 || s.team === 0));
      const to = same || any;
      if (to) Object.assign(to, { id: p.id, name: p.name });
    }
    shareLobby();
  }
  function sit(id, team, slot) {
    const seat = lobby.seats.find((s) => s.team === team && s.slot === slot);
    if (!seat || seat.id != null) return false;
    if (id === 0 && team !== 0) return false; // the host plays for the Moon team
    for (const s of lobby.seats) if (s.id === id) Object.assign(s, { id: null, name: '' });
    seat.id = id;
    seat.name = id === 0 ? myName() : clients.get(id)?.name || 'Guest';
    return true;
  }

  function hostMessage(from, msg) {
    const c = clients.get(from);
    if (msg.t === 'hello') {
      const name = cleanName(msg.name) || `Guest ${from}`;
      clients.set(from, { name, reader: makeInputReader() });
      sendTo(from, { t: 'welcome', id: from });
      status(`${name} joined`);
      // a free seat (Moon team first), unless the game is on
      if (!playing) {
        const free = lobby.seats.find((s) => s.id == null);
        if (free) sit(from, free.team, free.slot);
      }
      shareLobby();
    } else if (!c) {
      return;
    } else if (msg.t === 'seat' && !playing) {
      if (sit(from, msg.team === 1 ? 1 : 0, Number(msg.slot) | 0)) shareLobby();
    } else if (msg.t === 'i') {
      c.reader.take(msg);
    }
  }
  function clientLeft(id) {
    const c = clients.get(id);
    clients.delete(id);
    if (!lobby) return;
    for (const s of lobby.seats) if (s.id === id) Object.assign(s, { id: null, name: '' });
    if (playing && game) {
      // their player is AI from now on
      const pl = game.players.find((x) => x.human === id);
      if (pl) pl.human = null;
      hud.flash(`${c?.name || 'A player'} left: AI takes over`, 'info');
    }
    shareLobby();
  }

  /** the host's hud and sound for the game: shown here and sent to every guest */
  function wrapHud() {
    const last = {};
    const w = Object.create(hud);
    for (const m of HUD_CALLS) {
      w[m] = (...a) => {
        hud[m](...a);
        if (m === 'setShotClock') {
          const s = a[0] == null ? null : Math.ceil(a[0] - 1e-6);
          if (last[m] === s) return;
          last[m] = s;
          a = [s];
        }
        sendAll({ t: 'h', m, a });
      };
    }
    return w;
  }
  function wrapSound() {
    return {
      ...sound,
      whistle: (k) => {
        sound.whistle(k);
        sendAll({ t: 'w', k });
      },
    };
  }

  function startAsHost() {
    if (role !== 'host' || playing) return;
    const n = lobby.mode === '3v3' ? 3 : 2;
    const mySeat = lobby.seats.find((s) => s.id === 0) || { slot: 0 };
    const humans = lobby.seats.filter((s) => s.id != null && s.id !== 0).map((s) => ({ id: s.id, team: s.team, slot: s.slot, name: s.name }));
    playing = true;
    close();
    for (const c of clients.values()) c.reader = makeInputReader();
    game = startHostGame(lobby.mode, mySeat.slot, {
      humans,
      remoteInput: (id) => clients.get(id)?.reader.frame() || null,
      tell: (id, text, tone) => sendTo(id, { t: 'h', m: 'flash', a: [text, tone] }),
      youName: myName(),
      hud: wrapHud(),
      sound: wrapSound(),
      onPlay: (kind, team) => sendAll({ t: 'c', kind, team }),
    });
    // who is who: the guests build the same players in the same order
    const players = game.players.map((x) => ({ team: x.team, slot: x.slot, name: x.name, id: x.isYou ? 0 : x.human ?? null }));
    sendAll({ t: 'start', mode: lobby.mode, court: settings.gameplay.court, players });
    shareLobby();
    snapT = 0;
    void n;
  }

  // ---------- guest ----------
  async function join(address) {
    if (!api) return;
    const a = String(address || addrIn.value).trim();
    if (!a) {
      status('Type the host\'s address (it shows on their screen, like 192.168.1.20)', 'bad');
      return;
    }
    role = 'guest';
    guestVia = 'wifi';
    status(`Connecting to ${a}…`);
    const r = await api.join(a);
    if (!r?.ok) {
      role = null;
      status(r?.text || 'Can\'t join', 'bad');
    }
  }
  function guestMessage(msg) {
    if (msg.t === 'welcome') {
      myId = Number(msg.id) | 0;
      api?.find(false);
      status('');
      show('lobby');
    } else if (msg.t === 'lobby') {
      if (!msg.lobby || !Array.isArray(msg.lobby.seats)) return;
      lobby = {
        mode: msg.lobby.mode === '3v3' ? '3v3' : '2v2',
        hostName: cleanName(msg.lobby.hostName) || 'Host',
        seats: msg.lobby.seats.slice(0, 6).map((s) => ({ team: s.team === 1 ? 1 : 0, slot: Number(s.slot) | 0, id: s.id == null ? null : Number(s.id) | 0, name: cleanName(s.name) })),
      };
      paintLobby();
    } else if (msg.t === 'start') {
      guestStart(msg);
    } else if (msg.t === 's') {
      if (game?.players) game.snap = decodeSnapshot(msg, game.players.length) || game.snap;
    } else if (msg.t === 'h') {
      if (!playing || !HUD_CALLS.includes(msg.m) || !Array.isArray(msg.a)) return;
      guestHud(msg.m, msg.a);
    } else if (msg.t === 'w') {
      if (playing && ['short', 'double', 'long'].includes(msg.k)) sound.whistle(msg.k);
    } else if (msg.t === 'c') {
      if (!playing) return;
      const team = msg.team === 1 ? 1 : 0;
      if (!['score', 'steal', 'block', 'win'].includes(msg.kind)) return;
      crowd.react(msg.kind, team);
      sound.crowd(msg.kind === 'win' || msg.kind === 'score' ? (team === 0 ? 'cheer' : 'boo') : team === 0 ? 'cheer' : null);
    } else if (msg.t === 'end') {
      guestStop();
      endGame();
      openLobbyAgain();
    }
  }
  /** host's HUD calls, from this player's side (good for the Sun team is bad for the Moon team) */
  function guestHud(m, a) {
    const sun = game?.me?.team === 1;
    const flipTone = (k) => (sun && k === 'good' ? 'bad' : sun && k === 'bad' ? 'good' : k);
    const str = (v) => cleanText(v);
    if (m === 'setTeamScore') hud.setTeamScore(Number(a[0]) | 0, Number(a[1]) | 0, Number(a[2]) | 0, str(a[3]));
    else if (m === 'possession') hud.possession(a[0] === 1 ? 1 : 0, str(a[1]));
    else if (m === 'setShotClock') hud.setShotClock(a[0] == null ? null : Number(a[0]) || 0);
    else if (m === 'flash') hud.flash(str(a[0]), flipTone(['good', 'bad', 'info', ''].includes(a[1]) ? a[1] : ''));
    else if (m === 'shotResult') hud.shotResult(str(a[0]), sun ? !a[1] : Boolean(a[1]));
    else if (m === 'shotFeedback' && a[0] && typeof a[0] === 'object') {
      const f = a[0];
      hud.shotFeedback({ who: str(f.who), ours: sun ? !f.ours : Boolean(f.ours), timing: str(f.timing), contest: Number(f.contest) || 0, distance: Number(f.distance) || 0 });
    }
  }
  const cleanText = (v) => String(v ?? '').replace(/[<>&"]/g, '').slice(0, 80);

  function guestStart(msg) {
    if (!Array.isArray(msg.players) || msg.players.length > 6) return;
    const m = msg.mode === '3v3' ? '3v3' : '2v2';
    const roles = lineup(m);
    startGuestView(m, typeof msg.court === 'string' ? msg.court : null);
    const players = msg.players.map((x) => {
      const team = x.team === 1 ? 1 : 0;
      const slot = Math.max(0, Math.min(roles.length - 1, Number(x.slot) | 0));
      const p = makePlayer(scene, { ...(team ? AWAY_COLOURS : HOME_COLOURS), ...roles[slot].look }, { ratings: roles[slot].ratings });
      return { p, team, slot, name: cleanName(x.name), id: x.id == null ? null : Number(x.id) | 0, shown: false, releases: 0 };
    });
    const me = players.find((x) => x.id === myId) || players[0];
    game = { players, me, snap: null };
    playing = true;
    sendInput = makeInputSender();
    close();
  }
  function guestStop() {
    if (game?.players) for (const x of game.players) scene.remove(x.p.rig.root);
    game = null;
    playing = false;
  }
  /** draw the guest's view: players and ball from the latest snapshot */
  function guestUpdate(dt, ball) {
    const s = game?.snap;
    if (!s) return;
    const k = 1 - Math.exp(-dt * 25); // smoothing toward the host's positions
    s.players.forEach((q, i) => {
      const x = game.players[i];
      const p = x.p;
      if (!x.shown) {
        p.pos.set(q.x, 0, q.z);
        x.shown = true;
      }
      p.pos.x += (q.x - p.pos.x) * k;
      p.pos.z += (q.z - p.pos.z) * k;
      p.vel.set(q.vx, 0, q.vz);
      let df = q.facing - p.facing;
      df = Math.atan2(Math.sin(df), Math.cos(df));
      p.facing += df * k;
      Object.assign(p, {
        jump: q.jump, hasBall: q.hasBall, charging: q.charging, chargeTime: q.chargeTime, hand: q.hand,
        move: q.move, finish: q.finish, handsUp: q.handsUp, rebJump: q.rebJump, screening: q.screening,
        boxOut: q.boxOut, catchReady: q.catchReady, reachSide: q.reachSide, deny: q.deny,
        contest: q.contest, greenScale: q.greenScale,
      });
      if (q.reach > p.reach) p.reach = q.reach;
      if (q.passAnim > p.passAnim) p.passAnim = q.passAnim;
      if (q.releases !== x.releases) {
        x.releases = q.releases;
        p.justReleased = true;
      }
      p.pose(dt, s.ball.p.y);
    });
    ball.p.x += (s.ball.p.x - ball.p.x) * Math.min(1, k * 2);
    ball.p.y += (s.ball.p.y - ball.p.y) * Math.min(1, k * 2);
    ball.p.z += (s.ball.p.z - ball.p.z) * Math.min(1, k * 2);
    ball.v = { ...s.ball.v };
    const st = s.players[game.players.indexOf(game.me)].stats;
    hud.setStats([['PTS', st.pts], ['REB', st.reb], ['AST', st.ast], ['FG%', st.fga ? Math.round((st.fgm / st.fga) * 100) : '–']]);
  }

  // ---------- lobby ----------
  function paintLobby() {
    if (!lobby) return;
    const isHost = role === 'host';
    lobbyTitle.textContent = `${lobby.mode} · ${isHost ? 'your game' : `${lobby.hostName}'s game`}`;
    lobbyAddr.textContent = isHost
      ? api
        ? `Friends with the app on your WiFi will see this game in their list, or can type: ${hostAddresses.join(' or ') || 'this PC\'s address'}. Anyone (app or web) can join with a code.`
        : 'Invite friends with a code (they can play in the web version or the app, on the same network).'
      : 'Waiting for the host to start';
    root.querySelector('.lobby .invite-row').hidden = !isHost || playing;
    modeBtns.forEach((b) => {
      b.hidden = !isHost;
      b.classList.toggle('sel', b.dataset.lanmode === lobby.mode);
    });
    startBtn.hidden = !isHost;
    startBtn.disabled = playing;
    const roles = lineup(lobby.mode);
    seatsEl.replaceChildren();
    for (const team of [0, 1]) {
      const col = el('div', `team ${team ? 'sun' : 'moon'}`);
      col.append(el('h3', '', team ? 'Sun team' : 'Moon team'));
      for (const s of lobby.seats.filter((x) => x.team === team)) {
        const mine = s.id != null && s.id === (isHost ? 0 : myId);
        const b = el('button', `seat${mine ? ' mine' : ''}${s.id != null ? ' taken' : ''}`);
        b.type = 'button';
        b.append(el('span', 'num', `Player ${s.slot + 1} · ${roles[s.slot]?.name || ''}`), el('b', '', s.id == null ? 'AI' : s.name + (mine ? ' (you)' : '')));
        b.disabled = s.id != null || (isHost && team === 1) || playing;
        b.addEventListener('click', () => {
          if (isHost) {
            if (sit(0, team, s.slot)) shareLobby();
          } else sendHost({ t: 'seat', team, slot: s.slot });
        });
        col.append(b);
      }
      seatsEl.append(col);
    }
  }
  function openLobbyAgain() {
    if (!role) return;
    show('lobby');
    paintLobby();
  }

  function leave() {
    const wasPlaying = playing;
    if (role === 'guest') guestStop();
    if (api) api.stop();
    rtcHost.close();
    rtcGuest.close();
    guestVia = null;
    inviteBox.hidden = true;
    role = null;
    lobby = null;
    clients.clear();
    playing = false;
    game = null;
    if (wasPlaying) endGame();
  }

  // ---------- events from the network ----------
  function onNet(kind, data) {
    {
      if (kind === 'found') {
        if (role) return;
        found.set(data.address, { name: cleanName(data.name) || 'Someone', mode: data.mode, open: Number(data.open) || 0, at: performance.now() });
        paintFound();
        if (!statusEl.textContent.startsWith('Connecting')) status('');
      } else if (kind === 'status') {
        if (data.kind === 'connected') sendHost({ t: 'hello', name: myName() });
        else if (data.kind === 'error') status(cleanText(data.text), 'bad');
        else if (data.kind === 'closed' && role === 'guest') {
          const wasPlaying = playing;
          leave();
          if (!wasPlaying) open();
          status('The host left the game', 'bad');
          if (wasPlaying) hud.flash('The host left the game', 'bad');
        }
      } else if (kind === 'joined') {
        /* wait for their hello */
      } else if (kind === 'left') {
        if (role === 'host') clientLeft(data.id);
      } else if (kind === 'msg') {
        if (role === 'host') hostMessage(data.from, data.msg);
        else if (role === 'guest') guestMessage(data.msg);
      }
    }
  }
  api?.on(onNet);

  // ---------- codes ----------
  const copy = async (box) => {
    box.select();
    try {
      await navigator.clipboard.writeText(box.value);
      status('Copied', '');
    } catch {
      status('Press Ctrl+C to copy', '');
    }
  };
  // guest: paste the host's invite, get a reply code to send back
  root.querySelector('button.make-reply').addEventListener('click', async () => {
    if (!looksLikeCode(inviteIn.value)) return status('Paste the invite code the host sent you (it starts with MB1)', 'bad');
    try {
      leave();
      role = 'guest';
      guestVia = 'code';
      api?.find(false);
      status('Making your reply code…');
      replyOut.value = await rtcGuest.answer(inviteIn.value);
      replyBox.hidden = false;
      status('Send this reply code to the host. You join when they paste it.');
    } catch (e) {
      role = null;
      guestVia = null;
      status(`That code didn't work: ${cleanText(e.message)}`, 'bad');
    }
  });
  root.querySelector('button.copy-reply').addEventListener('click', () => copy(replyOut));
  // host: make an invite for one friend, then paste their reply
  root.querySelector('button.invite').addEventListener('click', async () => {
    if (role !== 'host') return;
    status('Making an invite code…');
    inviteOut.value = await rtcHost.invite();
    replyIn.value = '';
    inviteBox.hidden = false;
    status('Send the invite code to your friend, then paste their reply code here.');
  });
  root.querySelector('button.copy-invite').addEventListener('click', () => copy(inviteOut));
  root.querySelector('button.connect').addEventListener('click', async () => {
    if (!looksLikeCode(replyIn.value)) return status('Paste the reply code your friend sent back (it starts with MB1)', 'bad');
    try {
      await rtcHost.accept(replyIn.value);
      status('Connecting…');
      inviteBox.hidden = true;
    } catch (e) {
      status(`That code didn't work: ${cleanText(e.message)}`, 'bad');
    }
  });

  // ---------- buttons ----------
  root.querySelector('button.host').addEventListener('click', host);
  root.querySelector('button.join').addEventListener('click', () => join());
  addrIn.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') join();
  });
  root.querySelector('.home button.back').addEventListener('click', () => {
    close();
    onBack();
  });
  root.querySelector('.lobby button.leave').addEventListener('click', () => {
    leave();
    open();
  });
  startBtn.addEventListener('click', startAsHost);
  modeBtns.forEach((b) => b.addEventListener('click', () => setMode(b.dataset.lanmode)));
  root.querySelectorAll('.home button[data-hostmode]').forEach((b) =>
    b.addEventListener('click', () => {
      mode = b.dataset.hostmode;
      root.querySelectorAll('.home button[data-hostmode]').forEach((x) => x.classList.toggle('sel', x === b));
    })
  );
  setInterval(() => root.classList.contains('on') && !homeView.hidden && paintFound(), 1000);

  return {
    open,
    get isOpen() {
      return root.classList.contains('on');
    },
    get role() {
      return role;
    },
    /** a network game is on (host or guest) */
    get playing() {
      return playing;
    },
    get isGuest() {
      return role === 'guest' && playing;
    },
    /** the guest's own player (for the camera, ring and meter) */
    get me() {
      return role === 'guest' && game?.me ? game.me.p : null;
    },
    get offense() {
      return game?.snap?.offense ?? 0;
    },
    get full() {
      return game?.snap?.full ?? false;
    },
    /** every frame. Host: send a snapshot now and then. Guest: send input, draw the host's game. */
    tick(dt, { input, camYaw, shootHeld, ball }) {
      if (!playing) return;
      if (role === 'host' && game) {
        snapT += dt;
        if (snapT >= SNAP_EVERY) {
          snapT = 0;
          sendAll(encodeSnapshot({ players: game.players, ball, offense: game.game.offense, full: game.game.full }));
        }
      } else if (role === 'guest' && game) {
        sendHost(sendInput(input, camYaw, shootHeld));
        guestUpdate(dt, ball);
      }
    },
    /** host: the game ended (back to the lobby, everyone) */
    gameOver() {
      if (role !== 'host') return;
      playing = false;
      game = null;
      sendAll({ t: 'end' });
      shareLobby();
      openLobbyAgain();
    },
    leave,
    /** for automated checks */
    debug: { host, join, rtcHost, rtcGuest, codeJoin: () => { role = 'guest'; guestVia = 'code'; }, sit: (team, slot) => (role === 'host' ? sit(0, team, slot) && shareLobby() : sendHost({ t: 'seat', team, slot })), start: startAsHost, setMode, get lobby() { return lobby; }, get clients() { return clients.size; } },
  };
}
