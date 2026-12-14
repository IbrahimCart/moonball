// Multiplayer by copy-paste codes: a direct link between two browsers (WebRTC data channel), for the
// web version, and in the Windows app too (it's Chromium), so app and web players can share a game.
//
// No server: the host makes an invite code, the friend pastes it and gets a reply code, the host pastes
// the reply, and the two connect straight to each other. No STUN or TURN servers either (nothing on
// the internet), so it works between devices on the same network.
// A code is the connection offer or answer (SDP with its network candidates), compressed and written
// in base64url with a "MB1" prefix.

const PREFIX = 'MB1';
const MAX_MSG = 16 * 1024;
const RTC_CONFIG = { iceServers: [] };

async function squeeze(text) {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return PREFIX + btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function unsqueeze(code) {
  const c = String(code || '').replace(/\s+/g, '');
  if (!c.startsWith(PREFIX) || c.length > 20000) throw new Error('not a Moonball code');
  const b64 = c.slice(PREFIX.length).replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  const bytes = Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Response(stream).text();
}

/** wait until the connection has gathered its network candidates (at most 3 s) */
function gathered(pc) {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      if (pc.iceGatheringState === 'complete') {
        pc.removeEventListener('icegatheringstatechange', done);
        resolve();
      }
    };
    pc.addEventListener('icegatheringstatechange', done);
    setTimeout(resolve, 3000);
  });
}

const parse = (data) => {
  if (typeof data !== 'string' || data.length > MAX_MSG) return null;
  try {
    const m = JSON.parse(data);
    return m && typeof m === 'object' && typeof m.t === 'string' ? m : null;
  } catch {
    return null;
  }
};

/** is this a Moonball code at all (for the paste boxes) */
export const looksLikeCode = (s) => String(s || '').trim().startsWith(PREFIX);

/**
 * Host side. Each invite is one link for one friend.
 * @param onEvent (kind, data): 'joined' {id}, 'left' {id}, 'msg' {from, msg} (like the app's network)
 * @param firstId ids for these players start here (the app's WiFi players use small numbers)
 */
export function makeRtcHost(onEvent, firstId = 1001) {
  let nextId = firstId;
  const links = new Map(); // id -> {pc, ch}
  let pending = null; // the invite waiting for its reply: {id, pc, ch}

  async function invite() {
    if (pending) pending.pc.close();
    const id = nextId++;
    const pc = new RTCPeerConnection(RTC_CONFIG);
    const ch = pc.createDataChannel('moonball', { ordered: true });
    pending = { id, pc, ch };
    ch.onopen = () => {
      links.set(id, { pc, ch });
      if (pending?.id === id) pending = null;
      onEvent('joined', { id });
    };
    ch.onmessage = (e) => {
      const msg = parse(e.data);
      if (msg) onEvent('msg', { from: id, msg });
    };
    ch.onclose = () => {
      if (links.delete(id)) onEvent('left', { id });
    };
    pc.onconnectionstatechange = () => {
      if (['failed', 'closed'].includes(pc.connectionState) && links.delete(id)) onEvent('left', { id });
    };
    await pc.setLocalDescription(await pc.createOffer());
    await gathered(pc);
    return squeeze(JSON.stringify({ t: 'offer', sdp: pc.localDescription.sdp }));
  }

  /** the friend's reply code: connects them */
  async function accept(code) {
    if (!pending) throw new Error('Make an invite code first');
    const r = JSON.parse(await unsqueeze(code));
    if (r?.t !== 'answer' || typeof r.sdp !== 'string') throw new Error('That is an invite code, not a reply code');
    await pending.pc.setRemoteDescription({ type: 'answer', sdp: r.sdp });
  }

  function send(id, msg) {
    const l = links.get(id);
    if (l && l.ch.readyState === 'open') l.ch.send(JSON.stringify(msg));
  }

  return {
    invite,
    accept,
    has: (id) => links.has(id),
    send,
    sendAll(msg, except) {
      const text = JSON.stringify(msg);
      for (const [id, l] of links) if (id !== except && l.ch.readyState === 'open') l.ch.send(text);
    },
    kick(id) {
      links.get(id)?.pc.close();
      if (links.delete(id)) onEvent('left', { id });
    },
    close() {
      pending?.pc.close();
      pending = null;
      for (const l of links.values()) l.pc.close();
      links.clear();
    },
  };
}

/**
 * Guest side: the host's invite code in, a reply code out; then messages both ways.
 * @param onEvent (kind, data): 'status' {kind: 'connected' | 'closed'}, 'msg' {from: 0, msg}
 */
export function makeRtcGuest(onEvent) {
  let pc = null;
  let ch = null;

  async function answer(code) {
    close();
    const o = JSON.parse(await unsqueeze(code));
    if (o?.t !== 'offer' || typeof o.sdp !== 'string') throw new Error('That is a reply code, not an invite code');
    pc = new RTCPeerConnection(RTC_CONFIG);
    const mine = pc;
    mine.ondatachannel = (e) => {
      ch = e.channel;
      ch.onopen = () => onEvent('status', { kind: 'connected' });
      ch.onmessage = (ev) => {
        // (the host's snapshots are bigger than what a guest may send)
        if (typeof ev.data !== 'string' || ev.data.length > 1024 * 1024) return;
        try {
          const msg = JSON.parse(ev.data);
          if (msg && typeof msg === 'object' && typeof msg.t === 'string') onEvent('msg', { from: 0, msg });
        } catch {
          /* ignore */
        }
      };
      ch.onclose = () => pc === mine && onEvent('status', { kind: 'closed' });
    };
    mine.onconnectionstatechange = () => {
      if (pc === mine && mine.connectionState === 'failed') onEvent('status', { kind: 'error', text: 'Could not connect: are you on the same network?' });
    };
    await mine.setRemoteDescription({ type: 'offer', sdp: o.sdp });
    await mine.setLocalDescription(await mine.createAnswer());
    await gathered(mine);
    return squeeze(JSON.stringify({ t: 'answer', sdp: mine.localDescription.sdp }));
  }

  function close() {
    const old = pc;
    pc = null;
    ch = null;
    old?.close();
  }

  return {
    answer,
    send(msg) {
      if (ch && ch.readyState === 'open') ch.send(JSON.stringify(msg));
    },
    get open() {
      return Boolean(ch && ch.readyState === 'open');
    },
    close,
  };
}
