// Electron main process: one window, local files only, camera is the only permission allowed.
'use strict';

const { app, BrowserWindow, protocol, session, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs/promises');
const { resolveAppPath, APP_HOST } = require('./app-path');
const { loadSettingsCore } = require('./settings-core');
const { makeNet } = require('./net-main');

// During development (`npm start`), keep Electron's data folder inside the project
// instead of %AppData%. The installed game uses the normal per-user folder.
if (!app.isPackaged) {
  // scripted smoke checks get their own folder so they never change the owner's settings
  app.setPath('userData', path.join(__dirname, '.userdata', process.env.STREETBALL_SMOKE ? `smoke${(process.env.STREETBALL_SMOKE_ID || '').replace(/\W/g, '')}` : ''));
}

const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');

async function loadSettings() {
  const { parseSettings } = await loadSettingsCore();
  try {
    return parseSettings(await fs.readFile(settingsFile(), 'utf8'));
  } catch {
    return parseSettings('');
  }
}

async function saveSettings(input) {
  const { sanitizeSettings } = await loadSettingsCore();
  const clean = sanitizeSettings(input);
  await fs.mkdir(path.dirname(settingsFile()), { recursive: true });
  await fs.writeFile(settingsFile(), JSON.stringify(clean, null, 2), 'utf8');
  return clean;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.task': 'application/octet-stream',
  '.wav': 'audio/wav',
};

const APP_ORIGIN = `app://${APP_HOST}`;

// Serve the game from a custom secure scheme instead of file://, so ES modules,
// fetch() and (later) WebAssembly behave the same as in Chrome.
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

function createWindow(settings) {
  const win = new BrowserWindow({
    width: 1280,
    height: 720,
    fullscreen: Boolean(settings.graphics?.fullscreen),
    minWidth: 800,
    minHeight: 450,
    backgroundColor: '#0b0d14',
    title: 'Moonball',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      // smoke runs only: keep drawing when the window is behind other windows (long scripted checks)
      backgroundThrottling: !process.env.STREETBALL_SMOKE,
    },
  });

  // No navigation away from the app, no pop-up windows.
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(APP_ORIGIN + '/')) event.preventDefault();
  });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));

  // Dev-only smoke test: `$env:STREETBALL_SMOKE=1; npm start` loads the page, prints page errors,
  // saves a screenshot to smoke.png in the project folder, then quits.
  if (process.env.STREETBALL_SMOKE) {
    // the installed game has no console: it also writes the log next to its settings
    const say = (m) => {
      console.log(m);
      if (app.isPackaged) require('fs').appendFileSync(path.join(app.getPath('userData'), 'smoke-log.txt'), m + '\n');
    };
    win.webContents.on('console-message', (e) => {
      if (e.level === 'error' || e.level === 'warning') say(`[page ${e.level}] ${e.message}`);
    });
    win.webContents.on('did-fail-load', (_e, code, desc, url) => say(`[smoke] load failed ${code} ${desc} ${url}`));
    // Optional: STREETBALL_SMOKE_JS runs in the page before the screenshot; STREETBALL_SMOKE_OUT names the file.
    // A watchdog makes sure a stuck run always ends (and says where it got stuck).
    let stage = 'loading page';
    const limit = (Number(process.env.STREETBALL_SMOKE_WAIT) || 3000) + 30000;
    setTimeout(() => {
      say(`[smoke] TIMEOUT after ${Math.round(limit / 1000)} s, stuck at: ${stage}`);
      app.exit(2);
    }, limit).unref();
    win.webContents.once('did-finish-load', () => {
      stage = 'waiting before the script';
      setTimeout(async () => {
        if (process.env.STREETBALL_SMOKE_JS) {
          stage = 'running the script';
          await win.webContents.executeJavaScript(process.env.STREETBALL_SMOKE_JS);
          stage = 'waiting after the script';
          const wait = Number(process.env.STREETBALL_SMOKE_WAIT) || 3000;
          await new Promise((r) => setTimeout(r, wait));
        }
        stage = 'taking the screenshot';
        const img = await win.webContents.capturePage();
        const out = (process.env.STREETBALL_SMOKE_OUT || 'smoke').replace(/[^\w-]/g, '');
        // (the installed game can't write inside its own package: it saves next to its settings)
        const outDir = app.isPackaged ? app.getPath('userData') : __dirname;
        await fs.writeFile(path.join(outDir, `${out}.png`), img.toPNG());
        stage = 'reading the HUD';
        const text = await win.webContents.executeJavaScript(
          '[document.getElementById("info").textContent, document.getElementById("fps")?.textContent].join(" | ")'
        );
        say(`[smoke] loaded OK; HUD says: ${text}`);
        if (app.isPackaged) await fs.writeFile(path.join(outDir, `${out}.txt`), `loaded OK; HUD says: ${text}\n`);
        stage = 'quitting';
        app.quit();
      }, 4000);
    });
  }

  // Dev only: STREETBALL_PAGE=web/index.html loads the web build (npm run build:web) instead,
  // so the scripted smoke checks can test it at full speed. Ignored in the installed app.
  const devPage = !app.isPackaged && process.env.STREETBALL_PAGE;
  const page = devPage && /^[\w/-]+\.html$/.test(devPage) && !devPage.includes('..') ? devPage : 'index.html';
  win.loadURL(`${APP_ORIGIN}/${page}`);
}

// smoke runs only: Windows hides covered windows from Chromium, which then stops drawing them
if (process.env.STREETBALL_SMOKE) app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');

app.whenReady().then(async () => {
  // Read files straight from disk (not via file:// requests, which the request filter below blocks).
  protocol.handle('app', async (request) => {
    const filePath = resolveAppPath(request.url, __dirname);
    if (!filePath) return new Response('Not found', { status: 404 });
    try {
      const body = await fs.readFile(filePath);
      const type = MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
      return new Response(body, { status: 200, headers: { 'content-type': type } });
    } catch {
      return new Response('Not found', { status: 404 });
    }
  });

  // Allow only camera ("media") and only for the app's own pages. Everything else is denied.
  const ses = session.defaultSession;
  const isOwnPage = (url) => typeof url === 'string' && url.startsWith(APP_ORIGIN + '/');
  ses.setPermissionRequestHandler((webContents, permission, callback, details) => {
    const okMedia =
      permission === 'media' &&
      isOwnPage(details.requestingUrl) &&
      (!details.mediaTypes || details.mediaTypes.every((t) => t === 'video'));
    callback(okMedia);
  });
  // (Electron passes the origin as "app://game/" with a trailing slash. This check also decides
  // whether the page may see camera names, so it must say yes for video, and only video.)
  ses.setPermissionCheckHandler((webContents, permission, requestingOrigin, details) => {
    const origin = String(requestingOrigin || '').replace(/\/$/, '');
    const ok = permission === 'media' && origin === APP_ORIGIN && (!details?.mediaType || details.mediaType === 'video');
    if (process.env.STREETBALL_DEBUG_PERMS) console.log(`[perm-check] ${permission} origin=${requestingOrigin} details=${JSON.stringify(details)} -> ${ok}`);
    return ok;
  });

  // Block any request that is not to the app itself (no remote content).
  ses.webRequest.onBeforeRequest((details, callback) => {
    const u = details.url;
    const allowed = u.startsWith(APP_ORIGIN + '/') || u.startsWith('devtools://') || u.startsWith('data:') || u.startsWith('blob:');
    callback({ cancel: !allowed });
  });

  // Only accept IPC from the app's own page.
  const fromApp = (event) => {
    const url = event.senderFrame && event.senderFrame.url;
    return typeof url === 'string' && url.startsWith(APP_ORIGIN + '/');
  };
  ipcMain.handle('settings:load', (event) => (fromApp(event) ? loadSettings() : null));
  ipcMain.handle('settings:save', (event, s) => (fromApp(event) ? saveSettings(s) : null));
  ipcMain.handle('window:fullscreen', (event, on) => {
    if (!fromApp(event)) return false;
    const win = BrowserWindow.fromWebContents(event.sender);
    if (win) win.setFullScreen(Boolean(on));
    return Boolean(on);
  });

  // Same-WiFi multiplayer (net-main.js): host, find and join games; messages relayed to the page.
  let netPage = null; // the page that uses the network
  // (dev checks only: STREETBALL_LAN_LOOPBACK=1 hosts on 127.0.0.1, so no firewall prompt)
  const net = makeNet((channel, payload) => {
    if (netPage && !netPage.isDestroyed()) netPage.send(channel, payload);
  }, { loopback: !app.isPackaged && Boolean(process.env.STREETBALL_LAN_LOOPBACK) });
  const netCall = (fn) => (event, arg) => {
    if (!fromApp(event)) return null;
    netPage = event.sender;
    return fn(arg && typeof arg === 'object' ? arg : {});
  };
  ipcMain.handle('net:host', netCall((a) => net.host(a)));
  ipcMain.handle('net:join', netCall((a) => net.join(a)));
  ipcMain.handle('net:find', netCall((a) => net.find(Boolean(a.on))));
  ipcMain.handle('net:stop', netCall(() => net.stop()));
  ipcMain.handle('net:kick', netCall((a) => net.kick(a.id)));
  ipcMain.handle('net:info', netCall((a) => net.setInfo(a)));
  ipcMain.on('net:send', (event, arg) => {
    if (fromApp(event) && arg && typeof arg === 'object') net.out(arg);
  });
  app.on('before-quit', () => net.stop());

  const settings = await loadSettings();
  createWindow(settings);

  app.on('activate', async () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow(await loadSettings());
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// Never hand URLs to the OS browser from inside the game.
app.on('web-contents-created', (_e, contents) => {
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
});
