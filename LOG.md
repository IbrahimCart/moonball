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

## 2026-11-26: Court and look (brief step 2)

**Prompt:** "Commit, then step 2."

**What happened:**
- Step 1 commit failed at first because git had no author identity. I chose to use `artanlinked@gmail.com` (set for this repo only), then committed `61f86dd`.
- Added an import map so Three.js add-ons (OrbitControls, BufferGeometryUtils) load from `node_modules`, with its SHA-256 hash in the CSP so no `'unsafe-inline'` is needed.
- Settings file: `settings.json` holds quality, fullscreen, hand mode and volume, validated by `settings-core.js` (3 new unit tests). Dev runs keep Electron's data in `D:\streetball\.userdata` instead of `%AppData%`. The installed game will use the normal per-user folder.
- Everything visual is drawn in code on canvas: cracked asphalt with aggregate, stains and patches; painted court lines with wear, a painted key and a "MOONSHOT" centre circle; chain-link fence; a backboard with grime and ball marks; a basketball with seams; building windows; and lamp glows.
- Built a FIBA-size half court (15 x 14 m), hoop (pole, arms, backboard, rim, diamond-pattern net kept as line geometry for animation in step 5), fence with entrance gap, bench, trash can, 4 floodlights (spotlights with shadows plus glow sprites), a code-made skyline (110 buildings merged into one draw call) and a gradient dusk sky shader with faint stars.
- Camera: 4 preset views (C to cycle), mouse drag to orbit. The player follow camera comes in step 3.
- Quality toggle (button and Q key): Low turns off shadows and caps pixel ratio at 1. FPS readout at top right.
- **Problems found from screenshots and fixed:** buildings too close with giant windows (moved out, made shorter, smaller windows); the chain-link fence vanished at a distance (thicker wire plus `alphaToCoverage`); Three.js r187 removed `PCFSoftShadowMap` (switched to `PCFShadowMap` with a shadow radius); 381 draw calls (merged fence posts/rails and buildings, now 185 on High and 43 on Low).

**Tested (seen myself):**
- `npm test`: 6/6 pass.
- Electron smoke runs on this PC (RTX 3060 Ti, 1264x681 window): High 250 fps, worst frame 5 ms, 185 draw calls, 28k triangles. Low 250 fps, worst 5 ms, 43 calls, 7.4k triangles. Both hit what looks like the display's frame cap, so **this PC cannot show the speed difference between Low and High.** Laptop speed is not tested.
- Chrome view in the Claude Browser pane renders the same scene. Its fps reading (2-13) is not meaningful because the pane throttles frames. The quality button switched to Low and saved the setting to localStorage.

**Not tested / known weak spots:** fullscreen toggle (F) not tried; the nearest buildings read as plain black boxes and hide most of the sunset (to improve in step 5); High vs Low shadows look only slightly different from the default camera.

## Credits

- Hand-tracking code (`src/hands.js`, `src/gestures.js`) will be adapted from my earlier project *Air Orchestra* (private repo `IbrahimCart/air-orchestra`, branch `feature/level1-camera-audio`) in step 6.
