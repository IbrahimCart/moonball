// Same-WiFi multiplayer, Electron main process side. The page never opens sockets itself (it is
// sandboxed and may only load app:// files): it asks this module over IPC to host, find or join a game,
// and messages go back and forth through IPC.
//
// Host: a WebSocket server (the `ws` package) on TCP port GAME_PORT, and a UDP listener on FIND_PORT
//   that answers "is anyone hosting Moonball?" so other PCs can list the game. Both run only while
//   hosting and close when the host leaves. Only addresses on a private network (home / school WiFi:
//   192.168.x.x, 10.x.x.x, 172.16-31.x.x, 169.254.x.x) or this PC may connect; nothing from the internet.
// Joiner: sends the UDP "anyone hosting?" question as a broadcast (no listening port, so no firewall
//   prompt), lists the answers, and connects to the host's WebSocket.
// Messages are small JSON objects; anything malformed or too big is dropped.
'use strict';

const dgram = require('dgram');
const os = require('os');
const { WebSocketServer, WebSocket } = require('ws');

const GAME_PORT = 47800;
const FIND_PORT = 47801;
const MAX_PLAYERS = 5; // remote players (3v3 = 6 players, the host is one)
const MAX_MSG = 16 * 1024;
const MAGIC = 'moonball-lan-1';

/** true for addresses on a private network (or this PC) */
function isLocalAddress(addr) {
  const a = String(addr || '').replace(/^::ffff:/, '');
  if (a === '::1' || a === '127.0.0.1') return true;
  const m = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(a);
  if (!m) return /^fe80:/i.test(a) || /^f[cd][0-9a-f]{2}:/i.test(a); // IPv6 link-local / unique local
  const [x, y] = [Number(m[1]), Number(m[2])];
  return x === 10 || x === 127 || (x === 192 && y === 168) || (x === 172 && y >= 16 && y <= 31) || (x === 169 && y === 254);
}

/** this PC's IPv4 addresses on private networks, with each network's broadcast address */
function localNetworks() {
  const out = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const n of list || []) {
      if (n.family !== 'IPv4' || n.internal || !isLocalAddress(n.address)) continue;
      const ip = n.address.split('.').map(Number);
      const mask = n.netmask.split('.').map(Number);
      out.push({ address: n.address, broadcast: ip.map((b, i) => (b | (~mask[i] & 255)) & 255).join('.') });
    }
  }
  return out;
}

const clean = (s, max = 24) => String(s ?? '').replace(/[^\p{L}\p{N} ._'-]/gu, '').trim().slice(0, max);

function makeNet(send, { loopback = false } = {}) {
  // send(channel, payload) -> the page
  let server = null; // WebSocketServer while hosting
  let finder = null; // UDP socket answering "anyone hosting?" while hosting
  let hostInfo = null; // {name, mode, open}
  const clients = new Map(); // id -> ws (host)
  let nextId = 1;
  let conn = null; // WebSocket to the host (joiner)
  let search = null; // {sock, timer} while looking for games

  function stopHost() {
    for (const ws of clients.values()) ws.terminate();
    clients.clear();
    if (server) server.close();
    server = null;
    if (finder) finder.close();
    finder = null;
    hostInfo = null;
  }

  function host({ name, mode }) {
    stopAll();
    hostInfo = { name: clean(name) || 'Host', mode: mode === '3v3' ? '3v3' : '2v2', open: 0 };
    return new Promise((resolve) => {
      const wss = new WebSocketServer({ port: GAME_PORT, host: loopback ? '127.0.0.1' : undefined, maxPayload: MAX_MSG, clientTracking: true });
      wss.on('error', (e) => {
        send('net:status', { kind: 'error', text: e.code === 'EADDRINUSE' ? `Port ${GAME_PORT} is in use (another game hosting on this PC?)` : `Can't host: ${e.code || e.message}` });
        stopHost();
        resolve({ ok: false });
      });
      wss.on('listening', () => {
        server = wss;
        // answer "anyone hosting?" from other PCs on the network
        finder = dgram.createSocket({ type: 'udp4', reuseAddr: true });
        finder.on('error', () => {});
        finder.on('message', (buf, rinfo) => {
          if (buf.length > 200 || !isLocalAddress(rinfo.address) || buf.toString() !== `${MAGIC}?`) return;
          const reply = JSON.stringify({ m: MAGIC, name: hostInfo?.name, mode: hostInfo?.mode, open: hostInfo?.open ?? 0, port: GAME_PORT });
          finder?.send(reply, rinfo.port, rinfo.address);
        });
        finder.bind(FIND_PORT, loopback ? '127.0.0.1' : undefined);
        resolve({ ok: true, port: GAME_PORT, addresses: localNetworks().map((n) => n.address) });
      });
      wss.on('connection', (ws, req) => {
        const addr = req.socket.remoteAddress;
        if (!isLocalAddress(addr) || clients.size >= MAX_PLAYERS) {
          ws.close(1008, 'not allowed');
          return;
        }
        const id = nextId++;
        clients.set(id, ws);
        ws.on('message', (data, isBinary) => {
          if (isBinary || data.length > MAX_MSG) return;
          let msg;
          try {
            msg = JSON.parse(data.toString());
          } catch {
            return;
          }
          if (msg && typeof msg === 'object' && typeof msg.t === 'string') send('net:msg', { from: id, msg });
        });
        ws.on('close', () => {
          clients.delete(id);
          send('net:left', { id });
        });
        ws.on('error', () => {});
        send('net:joined', { id });
      });
    });
  }

  function stopJoin() {
    if (conn) conn.terminate();
    conn = null;
  }

  function join({ address }) {
    stopAll();
    const a = String(address || '').trim();
    const m = /^([\w.:-]+?)(?::(\d{2,5}))?$/.exec(a);
    if (!m) return { ok: false, text: 'That address doesn\'t look right (like 192.168.1.20)' };
    const hostAddr = m[1];
    if (!isLocalAddress(hostAddr)) return { ok: false, text: 'Only games on your own network (like 192.168.x.x)' };
    const port = Number(m[2] || GAME_PORT);
    const ws = new WebSocket(`ws://${hostAddr}:${port}`, { maxPayload: 1024 * 1024, handshakeTimeout: 4000 });
    conn = ws;
    ws.on('open', () => send('net:status', { kind: 'connected' }));
    ws.on('message', (data, isBinary) => {
      if (isBinary || ws !== conn) return;
      let msg;
      try {
        msg = JSON.parse(data.toString());
      } catch {
        return;
      }
      if (msg && typeof msg === 'object' && typeof msg.t === 'string') send('net:msg', { from: 0, msg });
    });
    ws.on('close', () => {
      if (ws === conn) {
        conn = null;
        send('net:status', { kind: 'closed' });
      }
    });
    ws.on('error', (e) => {
      if (ws === conn) send('net:status', { kind: 'error', text: `Can't reach ${hostAddr} (${e.code || 'error'})` });
    });
    return { ok: true };
  }

  /** look for hosts: broadcast the question every 1.5 s, report answers */
  function find(on) {
    if (search) {
      clearInterval(search.timer);
      search.sock.close();
      search = null;
    }
    if (!on) return { ok: true };
    const sock = dgram.createSocket('udp4');
    sock.on('error', () => {});
    sock.on('message', (buf, rinfo) => {
      if (buf.length > 400 || !isLocalAddress(rinfo.address)) return;
      try {
        const r = JSON.parse(buf.toString());
        if (r.m !== MAGIC) return;
        send('net:found', { address: rinfo.address, port: Number(r.port) || GAME_PORT, name: clean(r.name), mode: r.mode === '3v3' ? '3v3' : '2v2', open: Number(r.open) || 0 });
      } catch {
        /* not ours */
      }
    });
    const ask = () => {
      const q = Buffer.from(`${MAGIC}?`);
      // (this PC only in the dev loopback checks: otherwise a game hosted here would be listed twice)
      const targets = new Set(['255.255.255.255', ...(loopback ? ['127.0.0.1'] : []), ...localNetworks().map((n) => n.broadcast)]);
      for (const t of targets) sock.send(q, FIND_PORT, t, () => {});
    };
    sock.bind(0, () => {
      sock.setBroadcast(true);
      ask();
    });
    search = { sock, timer: setInterval(ask, 1500) };
    return { ok: true };
  }

  /** page -> network. Host: to = client id, or 'all' (except = id to skip). Joiner: to the host. */
  function out({ to, except, msg }) {
    let text;
    try {
      text = JSON.stringify(msg);
    } catch {
      return;
    }
    if (conn) {
      if (conn.readyState === WebSocket.OPEN) conn.send(text);
      return;
    }
    if (to === 'all') {
      for (const [id, ws] of clients) if (id !== except && ws.readyState === WebSocket.OPEN) ws.send(text);
    } else {
      const ws = clients.get(Number(to));
      if (ws && ws.readyState === WebSocket.OPEN) ws.send(text);
    }
  }

  function kick(id) {
    clients.get(Number(id))?.close(1000, 'removed');
  }

  function setInfo(info) {
    if (hostInfo) Object.assign(hostInfo, { open: Math.max(0, Math.min(5, Number(info.open) || 0)), mode: info.mode === '3v3' ? '3v3' : '2v2' });
  }

  function stopAll() {
    stopHost();
    stopJoin();
  }

  return { host, join, find, out, kick, setInfo, stop: () => (find(false), stopAll(), { ok: true }) };
}

module.exports = { makeNet, isLocalAddress, GAME_PORT, FIND_PORT };
