# Prompt and progress log

An honest log of how this project was built with Claude Code (Claude desktop app, Code tab) for TCSS 490 Artifact 5.

## 2026-11-26: Setup (brief step 1)

**Prompt:** I pasted my "Streetball Moonshot: PC build brief", which covers the project goals, decisions already made, permission rules and an 8-step plan.

**What happened:**
- Checked that the D: drive exists (about 790 GB free). Created `D:\streetball` after I said yes.
- Node.js was not installed. When I asked, Claude installed Node.js 26.13.1 LTS with `winget install --id OpenJS.NodeJS.LTS --exact`, and I approved the Windows admin prompt. npm 11.20.0 came with it.
- Looked up the current package versions and installed them pinned exactly: `electron@45.5.0`, `electron-builder@26.18.0` (dev) and `three@0.187.0`. `npm audit`: 0 vulnerabilities. Note: electron 45.5.0 had been published 2 days earlier.
- npm 11's install-script guard flagged `electron-winstaller` (pulled in by electron-builder). Claude left it unapproved because the NSIS installer target should not need it. This is not yet verified, since the first `npm run dist` is in step 8.
- `git init -b main`.
- Wrote `main.js` (custom `app://game/` scheme, context isolation, sandbox, camera-only permission, remote requests blocked), `preload.js`, `index.html` (strict CSP), `src/main.js` (empty scene: ground, grid, bouncing placeholder ball) and `app-path.js`, plus a unit test.
- First test run: 1 of 3 failed. The test was wrong, not the code: the URL parser already collapses encoded `..` segments, so the result stayed inside the folder. I rewrote the test to check "never resolves outside the app folder". All 3 pass.

- First `npm start`: Electron downloaded its runtime, and the window opened but showed a load error (`ERR_BLOCKED_BY_CLIENT`). Cause: my "block all non-app requests" filter also blocked the internal `file://` reads behind the `app://` scheme. Fix: the scheme handler now reads files from disk directly.
- Added a dev-only smoke mode (`$env:STREETBALL_SMOKE=1; npm start`) that loads the window, prints page errors, saves `smoke.png` and quits, so the Electron build can be checked without guessing.
- Replaced the deprecated `THREE.Clock` with `THREE.Timer` (Three.js printed a deprecation warning).

**Tested:**
- `npm test`: 3/3 pass.
- Electron smoke run: page loaded, HUD showed "Electron 45.5.0 · Three.js r187 · empty scene", no page errors or warnings, and the screenshot showed the grid floor and the ball.
- Chrome view via `py -m http.server 8000` in the Claude Browser pane: scene renders, no console errors.

**Not tested:** frame rate (no FPS readout yet), whether the camera permission rule works (no camera code yet), and packaging (`npm run dist`, step 8).

## Credits

- Hand-tracking code (`src/hands.js`, `src/gestures.js`) will be adapted from my earlier project *Air Orchestra* (private repo `IbrahimCart/air-orchestra`, branch `feature/level1-camera-audio`) in step 6.
