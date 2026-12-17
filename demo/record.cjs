// Records the Moonball demo video (TCSS 490 Artifact 5): plays a scripted walkthrough of the web build
// in an Electron window, with a designed overlay drawn on top of the game (title intro, chapter
// captions, fades, a closing card), captures every frame, and has ffmpeg write demo/moonball-demo.mp4.
// The captions also go to demo/captions.srt. Run from the project folder:
//   npm run build:web
//   npx electron demo/record.cjs
// Needs ffmpeg and ffprobe on PATH and Python (py) for the local web server (127.0.0.1 only).
const { app, BrowserWindow } = require('electron');
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { addMusic } = require('./music.cjs'); // quiet made-in-code background music

const ROOT = path.join(__dirname, '..');
const OUT = path.join(__dirname, 'moonball-demo.mp4');
const TMP = path.join(__dirname, 'moonball-demo.new.mp4'); // recorded here, then moved over OUT
const W = 1280;
const H = 720;
const FPS = 30;
const PORT = 8017;

// ----- the overlay: injected into the page, drawn over the game -----
const OVERLAY = `(() => {
  const css = document.createElement('style');
  css.textContent = \`
    #info, #title, #topright, #help { display: none !important; }
    #game { transition: filter .8s ease; }
    body.demo-blur #game { filter: blur(7px) brightness(.45) saturate(1.2); }
    body.demo-blur #hud, body.demo-blur #teambox, body.demo-blur #score, body.demo-blur #toast, body.demo-blur #contest, body.demo-blur #meter, body.demo-blur #statsbox, body.demo-blur [id*=stat], body.demo-blur [id*=feed], body.demo-blur [id*=shot] { visibility: hidden !important; }
    #demo { position: fixed; inset: 0; z-index: 9999; pointer-events: none; font-family: 'Segoe UI', Arial, sans-serif; color: #fff; }
    #demo .fade { position: absolute; inset: 0; background: #05060c; opacity: 0; transition: opacity .3s ease; }
    #demo .fade.on { opacity: 1; }
    #demo .vignette { position: absolute; inset: 0; background: radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,.55) 100%); }
    #demo .bars::before, #demo .bars::after { content: ''; position: absolute; left: 0; right: 0; height: 34px; background: #000; }
    #demo .bars::before { top: 0; } #demo .bars::after { bottom: 0; }
    #demo .cap { position: absolute; left: 48px; bottom: 62px; max-width: 760px; display: flex; gap: 16px; align-items: stretch;
      opacity: 0; transform: translateX(-30px); transition: opacity .45s ease, transform .45s cubic-bezier(.2,.8,.2,1); }
    #demo .cap.on { opacity: 1; transform: none; }
    #demo .cap .num { font: 800 15px/1 'Segoe UI', Arial; letter-spacing: 2px; color: #ff9a3c; padding-top: 6px; min-width: 44px; }
    #demo .cap .bar { width: 4px; border-radius: 2px; background: linear-gradient(#ffb347, #ff5f6d); box-shadow: 0 0 14px #ff7a45; }
    #demo .cap .box { background: rgba(8,10,22,.72); backdrop-filter: blur(6px); border: 1px solid rgba(255,255,255,.08); border-radius: 10px; padding: 12px 18px 13px; }
    #demo .cap h2 { margin: 0 0 4px; font: 800 26px/1.15 'Segoe UI', Arial; letter-spacing: .5px; text-transform: uppercase; }
    #demo .cap p { margin: 0; font: 400 17px/1.35 'Segoe UI', Arial; color: #d8dcef; }
    #demo .tag { position: absolute; top: 96px; left: 50%; transform: translateX(-50%); font: 700 13px/1 'Segoe UI', Arial; letter-spacing: 3px; text-transform: uppercase;
      color: #ffb347; background: rgba(8,10,22,.6); border: 1px solid rgba(255,179,71,.35); padding: 8px 12px; border-radius: 999px; opacity: 0; transition: opacity .5s; }
    #demo .tag.on { opacity: 1; }
    #demo .card { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; opacity: 0; transition: opacity .7s ease; }
    #demo .card.on { opacity: 1; }
    #demo .card .kicker { font: 700 15px/1 'Segoe UI', Arial; letter-spacing: 6px; text-transform: uppercase; color: #ffb347; margin-bottom: 18px; }
    #demo .card h1 { margin: 0; font: 900 116px/1 'Segoe UI', Arial; letter-spacing: 10px; text-transform: uppercase;
      background: linear-gradient(180deg, #fff 30%, #ffb347 70%, #ff5f6d); -webkit-background-clip: text; color: transparent;
      filter: drop-shadow(0 0 28px rgba(255,140,60,.45)); }
    #demo .card.on h1 { animation: rise 1.4s cubic-bezier(.2,.8,.2,1) both; }
    #demo .card .sub { margin-top: 20px; font: 400 22px/1.4 'Segoe UI', Arial; color: #dfe3f5; }
    #demo .card .chips { display: flex; gap: 12px; margin-top: 28px; }
    #demo .card .chips span { font: 600 15px/1 'Segoe UI', Arial; padding: 10px 16px; border-radius: 999px; background: rgba(255,255,255,.08); border: 1px solid rgba(255,255,255,.16); }
    #demo .card .url { margin-top: 30px; font: 700 26px/1 'Segoe UI', Arial; color: #ffb347; letter-spacing: 1px; }
    #demo .moon { position: absolute; width: 140px; height: 140px; border-radius: 50%; top: 70px; right: 120px; opacity: .9;
      background: radial-gradient(circle at 35% 35%, #f4f1e8, #b9b4a8 55%, #6f6b63); box-shadow: 0 0 60px rgba(255,255,255,.25); }
    #demo .cam { position: absolute; top: 120px; right: 48px; width: 320px; height: 240px; border-radius: 12px; overflow: hidden; opacity: 0; transition: opacity .5s;
      background: radial-gradient(ellipse at 50% 40%, #1d2340, #0a0c18); border: 1px solid rgba(255,179,71,.45); box-shadow: 0 0 30px rgba(255,140,60,.25); }
    #demo .cam.on { opacity: 1; }
    #demo .cam span { position: absolute; left: 12px; top: 10px; font: 700 12px/1 'Segoe UI', Arial; letter-spacing: 2px; color: #ffb347; }
    #demo .cam i { position: absolute; left: 12px; bottom: 10px; font: italic 400 12px/1 'Segoe UI', Arial; color: #aab; }
    #demo .cam b { position: absolute; right: 12px; bottom: 10px; font: 700 12px/1 'Segoe UI', Arial; color: #fff; }
    #demo .wipe { position: absolute; inset: 0; overflow: hidden; }
    #demo .wipe .strip { position: absolute; top: -140px; height: 1000px; left: 0; width: 3600px; transform: translateX(-3800px) skewX(-18deg); }
    #demo .wipe .strip i { position: absolute; top: 0; bottom: 0; }
    #demo .wipe .t { left: 0; width: 160px; background: linear-gradient(90deg, transparent, #ffb347); box-shadow: 0 0 50px #ff9a3c; }
    #demo .wipe .d { left: 160px; width: 2740px; background: #070914; }
    #demo .wipe .o { left: 2900px; width: 520px; background: linear-gradient(90deg, #ff5f6d, #ffb347); box-shadow: 0 0 70px #ff7a45; }
    #demo .wipe .h { left: 3420px; width: 110px; background: linear-gradient(90deg, #ffe2a8, #fff8ea); box-shadow: 0 0 50px #ffd08a; }
    #demo .wipe.go .strip { animation: sweep 1.2s cubic-bezier(.6,.05,.4,.95) both; }
    #demo .wipe .logo { position: absolute; left: 50%; top: 50%; width: 70px; height: 70px; margin: -35px; border-radius: 50%; opacity: 0;
      background: radial-gradient(circle at 35% 35%, #fff8e8, #ffb347 55%, #ff5f6d); box-shadow: 0 0 50px #ff9a3c; }
    #demo .wipe.go .logo { animation: blip 1.2s ease both; }
    @keyframes sweep { from { transform: translateX(-3800px) skewX(-18deg); } to { transform: translateX(1700px) skewX(-18deg); } }
    @keyframes blip { 0%, 42% { opacity: 0; transform: scale(.4); } 55% { opacity: 1; transform: scale(1); } 66%, 100% { opacity: 0; transform: scale(1.6); } }
    @keyframes rise { from { opacity: 0; transform: translateY(30px) scale(.96); letter-spacing: 30px; } to { opacity: 1; transform: none; } }
  \`;
  document.head.appendChild(css);
  const d = document.createElement('div');
  d.id = 'demo';
  d.innerHTML = '<div class="vignette"></div><div class="bars"></div><div class="tag"></div>' +
    '<div class="cap"><div class="num"></div><div class="bar"></div><div class="box"><h2></h2><p></p></div></div>' +
    '<div class="card"></div><div class="cam"><canvas width="320" height="240"></canvas><span>HAND MODE · WEBCAM</span><b></b><i>simulated hand data</i></div><div class="wipe"><div class="strip"><i class="t"></i><i class="d"></i><i class="o"></i><i class="h"></i></div><div class="logo"></div></div><div class="fade"></div>';
  document.body.appendChild(d);
  const $ = (s) => d.querySelector(s);
  window.__demo = {
    fade(on) { $('.fade').classList.toggle('on', on); },
    wipe() { $('.cap').classList.remove('on'); const w = $('.wipe'); w.classList.remove('go'); void w.offsetWidth; w.classList.add('go'); },
    cap(num, title, sub) {
      const c = $('.cap');
      c.classList.remove('on');
      setTimeout(() => { $('.num').textContent = num; $('h2').textContent = title; $('p').textContent = sub; c.classList.add('on'); }, 350);
    },
    cam(on) { $('.cam').classList.toggle('on', on); },
    hands(list, label) {
      const c = $('.cam canvas'), x = c.getContext('2d');
      x.clearRect(0, 0, 320, 240);
      $('.cam b').textContent = label || '';
      const bones = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]];
      list.forEach((h, k) => {
        const cx = h.reduce((a, p) => a + p.x, 0) / 21, cy = h.reduce((a, p) => a + p.y, 0) / 21;
        const flip = k ? -1 : 1; // the right hand is the mirror image of the left (thumbs toward the middle)
        const P = (p) => [(1 - (cx + (p.x - cx) * 2.2 * flip)) * 320, (cy + (p.y - cy) * 2.2) * 240]; // mirrored like the in-game preview, drawn larger
        x.strokeStyle = k ? '#ffb347' : '#6fd3ff'; x.lineWidth = 3; x.lineCap = 'round';
        bones.forEach(([a, b]) => { const [x1, y1] = P(h[a]), [x2, y2] = P(h[b]); x.beginPath(); x.moveTo(x1, y1); x.lineTo(x2, y2); x.stroke(); });
        x.fillStyle = '#fff'; h.forEach((p) => { const [px, py] = P(p); x.beginPath(); x.arc(px, py, 3, 0, 7); x.fill(); });
      });
    },
    noCap() { $('.cap').classList.remove('on'); },
    tag(text) { const t = $('.tag'); t.textContent = text || ''; t.classList.toggle('on', Boolean(text)); },
    card(html) {
      const c = $('.card');
      document.body.classList.toggle('demo-blur', Boolean(html));
      if (html) { c.innerHTML = html; requestAnimationFrame(() => c.classList.add('on')); } else c.classList.remove('on');
    },
  };
})()`;

// ----- the walkthrough -----
// Captioned scenes: [start s, end s, chapter title, caption, page script]. Extra actions: [at s, script].
// Page scripts use window.__streetball, the same hooks the smoke checks use (scripted input, no keyboard).
const TAP = (k) => `(() => { const inp = window.__streetball.input; inp['${k}'] = true; requestAnimationFrame(() => requestAnimationFrame(() => (inp['${k}'] = false))); })()`;
const SHOT = `(() => { const g = window.__streetball, inp = g.input, me = g.player;
  inp.shootDown = true; requestAnimationFrame(() => requestAnimationFrame(() => (inp.shootDown = false)));
  let done = false; const watch = () => { const m = me.meter();
    if (!done && m != null && m >= 0.82) { done = true; inp.shootUp = true; requestAnimationFrame(() => requestAnimationFrame(() => (inp.shootUp = false))); }
    if (!done) requestAnimationFrame(watch); }; requestAnimationFrame(watch); })()`;
const HANDS = `(async () => {
  const g = window.__streetball, D = window.__demo, wait = (ms) => new Promise((r) => setTimeout(r, ms));
  g.input.active = false; // the real input path: hands go through the same code as the webcam
  g.startMode('freestyle'); g.player.placeAt(0, 5, Math.PI); g.player.hasBall = true; D.cam(true);
  function fakeHand(cx, cy, pose = 'open', s = 0.08) {
    const mcp = { 5: [-0.3, -0.95], 9: [0, -1], 13: [0.28, -0.95], 17: [0.52, -0.85] };
    const pts = new Array(21);
    pts[0] = [0, 0]; pts[1] = [-0.35, -0.25]; pts[2] = [-0.55, -0.45]; pts[3] = [-0.72, -0.6]; pts[4] = [-0.85, -0.75];
    for (const m of [5, 9, 13, 17]) { const [x, y] = mcp[m]; pts[m] = [x, y];
      if (pose === 'fist') { pts[m + 1] = [x, y - 0.3]; pts[m + 2] = [x, y - 0.15]; pts[m + 3] = [x, y + 0.1]; }
      else { pts[m + 1] = [x, y - 0.45]; pts[m + 2] = [x, y - 0.75]; pts[m + 3] = [x, y - 1.0]; } }
    if (pose === 'pinch') pts[4] = [pts[8][0] + 0.05, pts[8][1] + 0.05];
    const ids = [0, 5, 9, 13, 17];
    const ox = ids.reduce((a, i) => a + pts[i][0], 0) / 5, oy = ids.reduce((a, i) => a + pts[i][1], 0) / 5;
    return pts.map(([x, y]) => ({ x: cx + (x - ox) * s, y: cy + (y - oy) * s, z: 0 }));
  }
  const raw = (mx) => 1 - mx;
  const L = (y = 0.55) => fakeHand(raw(0.27), y);
  const R = (pose = 'open', x = 0.6, y = 0.5) => fakeHand(raw(x), y, pose);
  const hold = async (fn, ms, label) => { const end = performance.now() + ms; while (performance.now() < end) { const h = fn(); g.hands.feed(h, 1 / 30); D.hands(h, label); await wait(33); } };
  await hold(() => [L(), R()], 600, 'ready');
  await hold(() => [L(0.44), R()], 1300, 'left hand up = run');
  await hold(() => [L(), R()], 700, 'centre = stop');
  for (let i = 1; i <= 5; i++) { const h = [L(), R('open', 0.6 + i * 0.07)]; g.hands.feed(h, 1 / 30); D.hands(h, 'swipe = dribble move'); await wait(33); }
  await hold(() => [L(), R()], 1400, 'swipe = dribble move');
  await hold(() => [L(), R('pinch')], 640, 'pinch = shoot');
  await hold(() => [L(), R('open')], 1600, 'open = release');
  await hold(() => [L(), R('fist')], 500, 'fist = ball machine pass');
  await hold(() => [L(), R()], 1500, 'ball machine passes');
})()`;
const INTRO = `<div class="moon"></div><div class="kicker">TCSS 490 · The Moonshot</div><h1>Moonball</h1>
  <div class="sub">3D streetball on the Moon, built with Claude Code</div>
  <div class="chips"><span>Electron + Three.js</span><span>Windows app + web</span><span>Multiplayer</span></div>`;
const OUTRO = `<div class="moon"></div><div class="kicker">Play it free</div><h1>Moonball</h1>
  <div class="chips"><span>173 automated tests</span><span>Windows installer</span><span>Web version</span><span>Same-WiFi + code multiplayer</span></div>
  <div class="url">ibrahimcart.github.io/moonball</div>
  <div class="sub" style="font-size:17px;margin-top:16px">Built step by step with Claude Code · every change on its own branch, play-tested before merging</div>`;

const SCENES = [
  [0, 6, 'Moonball', '3D streetball on the Moon, built with Claude Code (Electron + Three.js)', `(() => { const g = window.__streetball; g.input.active = true; g.startMode('3v3', 0); window.__demo.card(${JSON.stringify(INTRO)}); })()`],
  [6, 11, 'Main menu', 'Freestyle, 2v2, 3v3, multiplayer and settings', `(() => { const g = window.__streetball; window.__demo.card(null); g.input.active = false; g.openMenu(); })()`],
  [11, 22, 'Freestyle', 'Dribble moves picked by a right-stick flick, and a timed shot meter', `(() => { const g = window.__streetball; g.input.active = true; g.startMode('freestyle'); g.player.placeAt(0, 4, Math.PI); g.player.hasBall = true; })()`],
  [22, 33, 'Hand mode', 'Play with your webcam: left hand moves, swipe = dribble move, pinch and open = shot, fist = pass', HANDS],
  [33, 45, '3v3 full court', 'On the Moon, against AI teammates and opponents with their own ratings', `(() => { const g = window.__streetball; window.__demo.cam(false); g.input.active = true; g.startMode('3v3', 0); g.input.forward = 0; })()`],
  [45, 58, '2v2 · make it, take it', 'A green release goes in; the HUD shows timing, contest and the score', `(() => { const g = window.__streetball; g.startMode('2v2', 0);
    setTimeout(() => { const t = g.team, me = g.player; t.players.forEach((x) => (x.p.hasBall = false));
      const park = setInterval(() => t.players.forEach((x, i) => !x.isYou && x.p.placeAt(i % 2 ? -6 : 6, 5.5)), 16);
      setTimeout(() => clearInterval(park), 4500);
      me.placeAt(1.5, 0.4, Math.PI); me.hasBall = true; Object.assign(t.game, { offense: 0, needsClear: false }); }, 1500); })()`],
  [58, 74, 'Court themes', 'Pick a court in Settings: Downtown, Jungle, Tokyo or a Miami rooftop', `window.__streetball.themes.set('downtown')`],
  [74, 80, 'Moon team vs Sun team', 'The Moon is the default court, with an astronaut crowd in the stands', `(() => { const g = window.__streetball; g.themes.set('moon'); window.__demo.tag(null); g.crowd.react('score', 0); setTimeout(() => g.crowd.react('score', 0), 2000); })()`],
  [80, 92, 'Multiplayer', 'Same-WiFi games in the app, or copy-paste codes in the browser; AI fills empty spots', `(() => { const g = window.__streetball; g.input.active = false; g.openMenu(); document.getElementById('menu').classList.remove('on'); g.lan.open();
    setTimeout(() => g.lan.debug.host(), 600); setTimeout(() => document.querySelector('#lan button.invite').click(), 3500); })()`],
  [92, 100, 'Settings', 'Rebind every key and controller button; graphics, camera, difficulty and court', `(() => { const g = window.__streetball; document.getElementById('lan').classList.remove('on'); g.settingsUI.open(); })()`],
  [100, 110, 'Play it free', 'ibrahimcart.github.io/moonball: 173 tests, a Windows installer and a web version', `(() => { const g = window.__streetball; g.settingsUI.close?.(); document.getElementById('settings')?.classList.remove('on'); g.input.active = true; g.startMode('3v3', 0); window.__demo.noCap(); window.__demo.card(${JSON.stringify(OUTRO)}); })()`],
];
const ACTIONS = [
  [12.5, TAP('crossover')], [14, `window.__streetball.input.forward = 1`], [15, `window.__streetball.input.forward = 0`],
  [15.5, TAP('behindBack')], [17, TAP('crossover')], [18.5, SHOT],
  [36, `window.__streetball.input.forward = 1`], [39, `window.__streetball.input.forward = 0`],
  [48.5, SHOT],
  [58.1, `window.__demo.tag('Downtown')`], [62, `(() => { window.__streetball.themes.set('jungle'); window.__demo.tag('Jungle'); })()`],
  [66, `(() => { window.__streetball.themes.set('tokyo'); window.__demo.tag('Tokyo'); })()`],
  [70, `(() => { window.__streetball.themes.set('miami'); window.__demo.tag('Miami rooftop'); })()`],
];
const LENGTH = 110;

// the timeline: a quick fade to black before each scene, the scene, its caption (not on the title cards)
const steps = [];
SCENES.forEach(([at, , title, sub, js], i) => {
  if (i > 0) steps.push([at - 0.65, `window.__demo.wipe()`]); // the dark panel covers the screen at the scene change
  steps.push([at, js]);
  if (i > 0 && i < SCENES.length - 1) steps.push([at + 0.4, `window.__demo.cap(${JSON.stringify(String(i).padStart(2, '0'))}, ${JSON.stringify(title)}, ${JSON.stringify(sub)})`]);
});
steps.push(...ACTIONS);
steps.sort((a, b) => a[0] - b[0]);

const srtTime = (s) => {
  const ms = Math.round(s * 1000);
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
};
fs.writeFileSync(path.join(__dirname, 'captions.srt'), SCENES.map((s, i) => `${i + 1}\n${srtTime(s[0])} --> ${srtTime(s[1])}\n${s[2]}: ${s[3]}\n`).join('\n'));

app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.setPath('userData', path.join(ROOT, '.userdata', 'demo'));

app.whenReady().then(async () => {
  const server = spawn('py', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '-d', path.join(ROOT, 'web')], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 1500));
  const win = new BrowserWindow({ width: W, height: H, useContentSize: true, show: true, webPreferences: { backgroundThrottling: false, zoomFactor: 1 } });
  win.webContents.on('console-message', (_e, level, msg) => level >= 3 && console.log('[page]', msg));
  await win.loadURL(`http://127.0.0.1:${PORT}/`);
  await win.webContents.executeJavaScript(OVERLAY);
  await new Promise((r) => setTimeout(r, 2500)); // let the court and sounds load

  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'bgra', '-s', `${W}x${H}`, '-r', String(FPS), '-i', '-',
    '-vf', `fade=in:st=0:d=0.8,fade=out:st=${LENGTH - 1.2}:d=1.2`, '-c:v', 'libx264', '-preset', 'medium', '-crf', '21', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', TMP], { stdio: ['pipe', 'inherit', 'inherit'] });
  let latest = null;
  win.webContents.beginFrameSubscription(false, (img) => {
    const s = img.getSize();
    latest = (s.width === W && s.height === H ? img : img.resize({ width: W, height: H })).toBitmap();
  });

  const t0 = Date.now();
  let frames = 0;
  await new Promise((done) => {
    const tick = () => {
      const t = (Date.now() - t0) / 1000;
      while (steps.length && steps[0][0] <= t) win.webContents.executeJavaScript(steps.shift()[1]).catch((e) => console.log('[scene]', e.message));
      // constant frame rate: write the newest frame for every 1/30 s that has passed (repeats it if the page was slow)
      while (frames < Math.floor(t * FPS) && frames < LENGTH * FPS) {
        if (latest) ff.stdin.write(latest);
        frames++;
      }
      if (frames >= LENGTH * FPS) return done();
      setTimeout(tick, 5);
    };
    tick();
  });
  win.webContents.endFrameSubscription();
  ff.stdin.end();
  await new Promise((r) => ff.on('close', r));
  server.kill();
  addMusic(TMP, LENGTH);
  try {
    fs.renameSync(TMP, OUT);
  } catch (e) {
    console.log(`[demo] could not replace ${OUT} (is it open in a video player?): the new video is ${TMP}`);
    return app.quit();
  }
  const len = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', OUT]).toString().trim();
  console.log(`[demo] wrote ${OUT}: ${Number(len).toFixed(1)} s, ${(fs.statSync(OUT).size / 1e6).toFixed(1)} MB, ${frames} frames`);
  app.quit();
});
