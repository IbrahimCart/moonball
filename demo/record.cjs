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

const ROOT = path.join(__dirname, '..');
const OUT = path.join(__dirname, 'moonball-demo.mp4');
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
    @keyframes rise { from { opacity: 0; transform: translateY(30px) scale(.96); letter-spacing: 30px; } to { opacity: 1; transform: none; } }
  \`;
  document.head.appendChild(css);
  const d = document.createElement('div');
  d.id = 'demo';
  d.innerHTML = '<div class="vignette"></div><div class="bars"></div><div class="tag"></div>' +
    '<div class="cap"><div class="num"></div><div class="bar"></div><div class="box"><h2></h2><p></p></div></div>' +
    '<div class="card"></div><div class="fade"></div>';
  document.body.appendChild(d);
  const $ = (s) => d.querySelector(s);
  window.__demo = {
    fade(on) { $('.fade').classList.toggle('on', on); },
    cap(num, title, sub) {
      const c = $('.cap');
      c.classList.remove('on');
      setTimeout(() => { $('.num').textContent = num; $('h2').textContent = title; $('p').textContent = sub; c.classList.add('on'); }, 350);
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
const INTRO = `<div class="moon"></div><div class="kicker">TCSS 490 · The Moonshot</div><h1>Moonball</h1>
  <div class="sub">3D streetball on the Moon, built with Claude Code</div>
  <div class="chips"><span>Electron + Three.js</span><span>Windows app + web</span><span>Multiplayer</span></div>`;
const OUTRO = `<div class="moon"></div><div class="kicker">Play it free</div><h1>Moonball</h1>
  <div class="chips"><span>173 automated tests</span><span>Windows installer</span><span>Web version</span><span>Same-WiFi + code multiplayer</span></div>
  <div class="url">ibrahimcart.github.io/moonball</div>
  <div class="sub" style="font-size:17px;margin-top:16px">Built step by step with Claude Code · every change on its own branch, play-tested before merging</div>`;

const SCENES = [
  [0, 6, 'Moonball', '3D streetball on the Moon, built with Claude Code (Electron + Three.js)', `(() => { const g = window.__streetball; g.input.active = true; g.startMode('3v3', 0); window.__demo.card(${JSON.stringify(INTRO)}); })()`],
  [6, 12, 'Main menu', 'Freestyle, 2v2, 3v3, multiplayer and settings', `(() => { const g = window.__streetball; window.__demo.card(null); g.input.active = false; g.openMenu(); })()`],
  [12, 24, 'Freestyle', 'Dribble moves picked by a right-stick flick, and a timed shot meter', `(() => { const g = window.__streetball; g.input.active = true; g.startMode('freestyle'); g.player.placeAt(0, 4, Math.PI); g.player.hasBall = true; })()`],
  [24, 37, '3v3 full court', 'On the Moon, against AI teammates and opponents with their own ratings', `(() => { const g = window.__streetball; g.startMode('3v3', 0); g.input.forward = 0; })()`],
  [37, 51, '2v2 · make it, take it', 'A green release goes in; the HUD shows timing, contest and the score', `(() => { const g = window.__streetball; g.startMode('2v2', 0);
    setTimeout(() => { const t = g.team, me = g.player; t.players.forEach((x) => (x.p.hasBall = false));
      const park = setInterval(() => t.players.forEach((x, i) => !x.isYou && x.p.placeAt(i % 2 ? -6 : 6, 5.5)), 16);
      setTimeout(() => clearInterval(park), 4500);
      me.placeAt(1.5, 0.4, Math.PI); me.hasBall = true; Object.assign(t.game, { offense: 0, needsClear: false }); }, 1500); })()`],
  [51, 71, 'Court themes', 'Pick a court in Settings: Downtown, Jungle, Tokyo or a Miami rooftop', `window.__streetball.themes.set('downtown')`],
  [71, 77, 'Moon team vs Sun team', 'The Moon is the default court, with an astronaut crowd in the stands', `(() => { const g = window.__streetball; g.themes.set('moon'); window.__demo.tag(null); g.crowd.react('score', 0); setTimeout(() => g.crowd.react('score', 0), 2000); })()`],
  [77, 90, 'Multiplayer', 'Same-WiFi games in the app, or copy-paste codes in the browser; AI fills empty spots', `(() => { const g = window.__streetball; g.input.active = false; g.openMenu(); document.getElementById('menu').classList.remove('on'); g.lan.open();
    setTimeout(() => g.lan.debug.host(), 600); setTimeout(() => document.querySelector('#lan button.invite').click(), 3500); })()`],
  [90, 100, 'Settings', 'Rebind every key and controller button; graphics, camera, difficulty and court', `(() => { const g = window.__streetball; document.getElementById('lan').classList.remove('on'); g.settingsUI.open(); })()`],
  [100, 110, 'Play it free', 'ibrahimcart.github.io/moonball: 173 tests, a Windows installer and a web version', `(() => { const g = window.__streetball; g.settingsUI.close?.(); document.getElementById('settings')?.classList.remove('on'); g.input.active = true; g.startMode('3v3', 0); window.__demo.noCap(); window.__demo.card(${JSON.stringify(OUTRO)}); })()`],
];
const ACTIONS = [
  [13.5, TAP('crossover')], [15, `window.__streetball.input.forward = 1`], [16, `window.__streetball.input.forward = 0`],
  [16.5, TAP('behindBack')], [18, TAP('crossover')], [20, SHOT],
  [27, `window.__streetball.input.forward = 1`], [30, `window.__streetball.input.forward = 0`],
  [40.5, SHOT],
  [51.1, `window.__demo.tag('Downtown')`], [56, `(() => { window.__streetball.themes.set('jungle'); window.__demo.tag('Jungle'); })()`],
  [61, `(() => { window.__streetball.themes.set('tokyo'); window.__demo.tag('Tokyo'); })()`],
  [66, `(() => { window.__streetball.themes.set('miami'); window.__demo.tag('Miami rooftop'); })()`],
];
const LENGTH = 110;

// the timeline: a quick fade to black before each scene, the scene, its caption (not on the title cards)
const steps = [];
SCENES.forEach(([at, , title, sub, js], i) => {
  if (i > 0) steps.push([at - 0.3, `window.__demo.fade(true)`]);
  steps.push([at, js]);
  if (i > 0) steps.push([at + 0.15, `window.__demo.fade(false)`]);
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
    '-vf', `fade=in:st=0:d=0.8,fade=out:st=${LENGTH - 1.2}:d=1.2`, '-c:v', 'libx264', '-preset', 'medium', '-crf', '21', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', OUT], { stdio: ['pipe', 'inherit', 'inherit'] });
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
  const len = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', OUT]).toString().trim();
  console.log(`[demo] wrote ${OUT}: ${Number(len).toFixed(1)} s, ${(fs.statSync(OUT).size / 1e6).toFixed(1)} MB, ${frames} frames`);
  app.quit();
});
