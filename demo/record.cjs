// Records the Moonball demo video (TCSS 490 Artifact 5): plays a scripted walkthrough of the web build
// in an Electron window, captures every frame, and has ffmpeg write demo/moonball-demo.mp4 with the
// captions below burned in. Run from the project folder:
//   npm run build:web
//   npx electron demo/record.cjs
// Needs ffmpeg and ffprobe on PATH and Python (py) for the local web server (127.0.0.1 only).
const { app, BrowserWindow } = require('electron');
const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(__dirname, 'moonball-demo.mp4');
const RAW = path.join(__dirname, 'raw.mp4');
const W = 1280;
const H = 720;
const FPS = 30;
const PORT = 8017;

// [start s, end s, caption, page script run at the start]. The page scripts use window.__streetball,
// the same hooks the smoke checks use (scripted input instead of a keyboard).
const SHOT = `(() => { const g = window.__streetball, inp = g.input, me = g.player;
  inp.shootDown = true; requestAnimationFrame(() => requestAnimationFrame(() => (inp.shootDown = false)));
  let done = false; const watch = () => { const m = me.meter();
    if (!done && m != null && m >= 0.82) { done = true; inp.shootUp = true; requestAnimationFrame(() => requestAnimationFrame(() => (inp.shootUp = false))); }
    if (!done) requestAnimationFrame(watch); }; requestAnimationFrame(watch); })()`;
const TAP = (k) => `(() => { const inp = window.__streetball.input; inp['${k}'] = true; requestAnimationFrame(() => requestAnimationFrame(() => (inp['${k}'] = false))); })()`;
const SCENES = [
  [0, 7, 'Moonball: a 3D streetball game I built with Claude Code (Electron + Three.js)', `window.__streetball.openMenu()`],
  [7, 19, 'Freestyle: dribble moves picked by a right-stick flick, and a timed shot meter', `(() => { const g = window.__streetball; g.input.active = true; g.startMode('freestyle'); g.player.placeAt(0, 4, Math.PI); g.player.hasBall = true; })()`],
  [8.5, null, null, TAP('crossover')],
  [10, null, null, `window.__streetball.input.forward = 1`],
  [11, null, null, `window.__streetball.input.forward = 0`],
  [11.5, null, null, TAP('behindBack')],
  [13, null, null, TAP('crossover')],
  [15, null, null, SHOT],
  [19, 32, '3v3 full court on the Moon, against AI teammates and opponents', `(() => { const g = window.__streetball; g.startMode('3v3', 0); g.input.forward = 0; })()`],
  [22, null, null, `window.__streetball.input.forward = 1`],
  [25, null, null, `window.__streetball.input.forward = 0`],
  [32, 47, '2v2, make it, take it: a green release goes in, and the HUD shows timing, contest and score', `(() => { const g = window.__streetball; g.startMode('2v2', 0);
    setTimeout(() => { const t = g.team, me = g.player; t.players.forEach((x) => (x.p.hasBall = false));
      const park = setInterval(() => t.players.forEach((x, i) => !x.isYou && x.p.placeAt(i % 2 ? -6 : 6, 5.5)), 16);
      setTimeout(() => clearInterval(park), 4500);
      me.placeAt(1.5, 0.4, Math.PI); me.hasBall = true; Object.assign(t.game, { offense: 0, needsClear: false }); }, 1500); })()`],
  [35.5, null, null, SHOT],
  [47, 52, 'Court themes: Downtown', `window.__streetball.themes.set('downtown')`],
  [52, 57, 'Court themes: Jungle', `window.__streetball.themes.set('jungle')`],
  [57, 62, 'Court themes: Tokyo', `window.__streetball.themes.set('tokyo')`],
  [62, 67, 'Court themes: Miami rooftop', `window.__streetball.themes.set('miami')`],
  [67, 72, 'The Moon is the default court: Moon team vs Sun team, with an astronaut crowd', `(() => { const g = window.__streetball; g.themes.set('moon'); g.crowd.react('score', 0); setTimeout(() => g.crowd.react('score', 0), 2000); })()`],
  [72, 85, 'Multiplayer: same-WiFi games in the app, or copy-paste codes in the browser; AI fills empty spots', `(() => { const g = window.__streetball; g.input.active = false; g.openMenu(); document.getElementById('menu').classList.remove('on'); g.lan.open();
    setTimeout(() => g.lan.debug.host(), 600); setTimeout(() => document.querySelector('#lan button.invite').click(), 3500); })()`],
  [85, 96, 'Settings: rebind every key and controller button, graphics, camera, difficulty and court', `(() => { const g = window.__streetball; g.lan.close?.(); document.getElementById('lan').classList.remove('on'); g.settingsUI.open(); })()`],
  [96, 106, 'Built step by step with Claude Code: 173 tests, a Windows installer and a web version. Play it at ibrahimcart.github.io/moonball', `(() => { const g = window.__streetball; g.settingsUI.close?.(); g.input.active = true; g.startMode('3v3', 0); })()`],
];
const LENGTH = 106;

const srtTime = (s) => {
  const ms = Math.round(s * 1000);
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
};
fs.writeFileSync(
  path.join(__dirname, 'captions.srt'),
  SCENES.filter((s) => s[2])
    .map((s, i) => `${i + 1}\n${srtTime(s[0])} --> ${srtTime(s[1])}\n${s[2]}\n`)
    .join('\n'),
);

app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.setPath('userData', path.join(ROOT, '.userdata', 'demo'));

app.whenReady().then(async () => {
  const server = spawn('py', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1', '-d', path.join(ROOT, 'web')], { stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 1500));
  const win = new BrowserWindow({ width: W, height: H, useContentSize: true, show: true, webPreferences: { backgroundThrottling: false, zoomFactor: 1 } });
  win.webContents.on('console-message', (_e, level, msg) => level >= 2 && console.log('[page]', msg));
  await win.loadURL(`http://127.0.0.1:${PORT}/`);
  await new Promise((r) => setTimeout(r, 2500)); // let the court and sounds load

  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'bgra', '-s', `${W}x${H}`, '-r', String(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', RAW], { stdio: ['pipe', 'inherit', 'inherit'] });
  let latest = null;
  win.webContents.beginFrameSubscription(false, (img) => {
    const s = img.getSize();
    latest = (s.width === W && s.height === H ? img : img.resize({ width: W, height: H })).toBitmap();
  });

  const t0 = Date.now();
  let frames = 0;
  const pending = SCENES.map((s) => ({ at: s[0], js: s[3] }));
  await new Promise((done) => {
    const tick = () => {
      const t = (Date.now() - t0) / 1000;
      while (pending.length && pending[0].at <= t) win.webContents.executeJavaScript(pending.shift().js).catch((e) => console.log('[scene]', e.message));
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

  // burn in the captions (white text on a dark box at the bottom)
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', 'raw.mp4', '-vf', "subtitles=captions.srt:force_style='FontName=Arial,FontSize=20,PrimaryColour=&H00FFFFFF,BorderStyle=3,OutlineColour=&H90000000,Outline=6,Shadow=0,MarginV=18'", '-c:v', 'libx264', '-preset', 'medium', '-crf', '21', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', 'moonball-demo.mp4'], { cwd: __dirname, stdio: 'inherit' });
  fs.unlinkSync(RAW);
  const len = execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', OUT]).toString().trim();
  console.log(`[demo] wrote ${OUT}: ${Number(len).toFixed(1)} s, ${(fs.statSync(OUT).size / 1e6).toFixed(1)} MB, ${frames} frames`);
  app.quit();
});
