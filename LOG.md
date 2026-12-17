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

## 2026-11-26: Design changes (no code)

Before step 3, I changed the plan, and it's recorded in `CLAUDE.md`: the court moves to the **Moon**, with a crowd of varied **astronauts** that cheer or boo (low gravity for the crowd only, normal gravity in the game). The game has **3v3 and 2v2** modes instead of 1v1, and a **main menu** to pick teammates and opponents. **I'm locked to one player** and give orders to AI teammates with keys (1/2, R+1/2, T+1/2). Workflow: every change goes on its own branch, and I merge it into `main` after I test it. I merged step 2 into `main` after trying it.

## 2026-11-26: Player, ball and shooting (brief step 3, branch `step-3-player-ball`)

**Prompt:** "merge it" (then continue with step 3).

**What happened:**
- Game logic that needs no browser lives in `src/sim/` (with `src/package.json` marking `src/` as ES modules so Node tests can import it):
  - `ballPhysics.js`: Earth gravity, 480 Hz sub-steps, ground bounces with friction, collisions with the rim (as a torus), backboard, hoop pole and fence, a net that slows the ball, and basket detection (ball centre passes down through the rim, counted once).
  - `shooting.js`: timing meter (fills in 0.8 s, green zone at 0.82 ± 0.06), early = short and late = long, sideways spread, a sprinting penalty, launch velocity from projectile maths, and 2/3-point rules including the corners.
- Code-made astronaut (`astronaut.js`): helmet with gold visor, backpack with jersey number, shoulder and knee pads, boots and chest LEDs, with a simple joint rig and a run cycle, dribble arm and shooting pose. Colours, visor, height, build and number can change per character (for the roster and crowd later).
- `player.js`: camera-relative WASD, sprint, dribbling bounce, hold-to-charge jump shot, auto pickup of loose balls. `camera.js`: new follow camera (default). `hud.js`: score, FG count, shot meter next to the player, "Perfect release / Early / Late / Swish! +3" messages.
- **Tuning with a simulation:** I wrote a scratch script that fired 300 shots per cell. At first late releases went in 90% of the time (the backboard saved them) and early ones almost never. I scaled early and late errors differently, and now the edges of the white zone make about 35–55% from mid-range, worse from three.
- **Bugs found from screenshots and fixed:** the rig's left and right were swapped (it dribbled with the wrong hand), the jersey number was on the front of the backpack, and the suit looked like a stick figure (made it bulkier, added a pelvis).

**Tested (seen myself):**
- `npm test`: 18/18 pass (12 new physics/shooting tests, including "perfect releases go in from 7 spots × 3 random seeds" and "very early/late releases miss").
- Scripted Electron runs: a perfect shot from the top of the key went in for 3 points, the rebound was picked up, and a very early shot missed. Screenshots showed the ball in flight, the shot meter while charging, and the follow camera. High quality: 248–250 fps on this PC with the player in the scene (297 draw calls).

**Not tested:** how it **feels** with a real keyboard (only scripted input so far), Low quality with the player, the front of the astronaut close up, and the steal/block key (it needs a defender, step 4).

## 2026-11-27: Dribble moves (branch `step-3b-dribble-moves`)

**Prompt:** "its working, can we add crossover animations. have crossover be "C" and behind the back be "B""

**What happened:**
- I played step 3 and it worked. Step 3 is not merged into `main` yet; this branch is built on top of it.
- The player can now dribble with either hand. **C** = crossover (one bounce in front of the body to the other hand), **B** = behind the back (the ball swings behind the legs to the other hand). Each move gives a small burst toward the new side, both arms reach for the ball, and the body leans (crossover) or twists (behind the back). Pressing Space during a move cancels it and starts the shot.
- The camera key moved from C to **V**.

**Tested (seen myself):**
- `npm test`: 18/18 pass (no new unit tests; the move code lives in `player.js`, which needs Three.js).
- Scripted Electron run (`tests/smoke/dribble-moves-check.js`): right hand → crossover → left hand → behind the back → right hand, ball stayed within 0.47 m of the player, still holding it at the end. 246–250 fps.
- Screenshots mid-move (`tests/smoke/dribble-move-pose.js`) show the crossover bounce in front and the behind-the-back bounce behind the legs.
- One screenshot run showed a shot I hadn't scripted. It did not happen again in three reruns; most likely a real key press reached the window while it loaded, but that is a guess.

**Not tested:** how the moves feel with a real keyboard, doing moves while sprinting, and chaining moves quickly.

### Follow-up: facing bug and signature-style moves

**Prompt:** "when i ran the game, the player doesnt face the side im mving to. also, i would like the player to have an animation while doing moves. make the crossover look like allen iverson doing it and make the behind the back look like jamal crawford"

- **Facing bug (my mistake in the first moves commit):** a code comment accidentally swallowed the line that turns the player toward where it's moving, so the player always faced the hoop. A new scripted check (`tests/smoke/facing-check.js`) showed facing stuck at 180° while moving at 108°, 32° and −65°. After the fix, facing is within 1–3° of the movement direction.
- Moves are now keyframed timelines in `src/sim/moves.js` (pure maths, unit tested), and the astronaut rig gained a crouch, sideways leg steps, body lean and a head that stays level.
  - **Crossover (Iverson-style hesitation crossover), 0.62 s:** slow down and sell one way with a wide, low pound dribble, a shoulder dip and a wide stance, then whip the ball low across the body and burst the other way with a lunge step and a hard lean.
  - **Behind the back (Crawford-style), 0.5 s:** stays tall and loose, sweeps the ball back with a long, nearly straight arm, wraps it round the hips with a hip turn while the opposite leg strides through, then carries on in stride.
- These are my own keyframe interpretations of those players' styles, not motion capture.

**Tested (seen myself):** `npm test` 30/30 pass (12 new: each move starts in one hand and ends in the other, bounces on the floor, stays clear of the legs, and crosses in front of or behind the body). Scripted Electron run: hands switch right → left → right, ball within 0.56 m, 250 fps. Side and front screenshots mid-move show the sell, low cross, lunge and lean for the crossover, and the arm sweep, bounce behind and stride-through for the behind-the-back.

**Not tested:** how it feels on a real keyboard, and whether the moves read well from the follow camera at full speed (screenshots are still frames).

## 2026-11-27: Xbox controller (branch `step-3c-controller`, on top of the dribble moves)

**Prompt:** "make it compatible with a xbox controlelr"

**What happened:**
- Uses the browser Gamepad API (built into Electron, no install, no permission, nothing leaves the PC). The button mapping is pure code in `src/sim/gamepad.js` so it can be unit tested.
- **Controls:** left stick moves (analog, with a dead zone for stick drift), RT sprints, hold/release X to shoot, LB or a right-stick sideways flick for a crossover, RB or a right-stick down flick for a behind-the-back, View cycles the camera. Scoring gives a short rumble. The help line changes when a controller connects.
- Keyboard and controller work together. A shot starts on the first press of Space or X and releases when neither is held.
- A and B are left free on purpose for passing and steals/blocks in step 4. The D-pad stays free for teammate orders.

**Tested (seen myself):** `npm test` 37/37 pass (7 new: dead zone, stick directions, sprint/shoot, one move per press, flick once per flick, camera button, choosing the right controller). Scripted Electron run with a **fake** controller fed into the game's real input code: the stick moved the player 2.18 m, LB did a crossover, a down-flick did a behind-the-back, and holding then releasing X fired a shot.

**Not tested:** a **real** Xbox controller. I don't have one connected, so whether Windows and Electron hand it to the game, the feel of the stick, and rumble are all unconfirmed.

## 2026-11-27: Player animation overhaul (branch `step-3d-animation`, on top of the controller branch)

**Prompt:** "they animation looks so stiff. are there ways to make the overall movement of the player better and look like an nba player". Claude listed why it looked stiff and 8 fixes, and I said "do the full set" (everything except syncing the dribble to the footsteps, which waits until I've seen this).

**What happened (all still code-made, no motion-capture downloads):**
- **Rig upgrade:** the astronaut now has a pelvis that turns and drops, a two-part spine, ankles, wrists and a backpack on a pivot.
- **Ready stance:** knees bent, hips low, chest forward, wide staggered feet (off-hand foot forward), a light bounce, and the free arm out to protect the ball.
- **Speed-matched gait (`src/sim/gait.js`):** stride length and step rate follow speed, sprinting has a moment with both feet off the ground, arms swing against the legs with elbows bending more at speed, and the hips and shoulders twist against each other.
- **Planted feet:** two-bone leg IK puts each foot exactly on its target, and a foot on the ground moves back at exactly the body's speed so it doesn't slide. The ankles keep the soles flat.
- **Momentum:** leans forward when speeding up, crouches and leans back when braking, banks into turns, and shuffles the feet when turning on the spot.
- **Follow-through and lag:** springs make the head, backpack, arms, crouch and lean trail behind and settle with a small overshoot.
- **Jump shot:** dips to load, rises into the set point with the wrist cocked, releases, holds the follow-through with the wrist snapped down, tucks the legs in the air, and absorbs the landing.
- The crossover and behind-the-back now run on the new rig too.
- Added a debug camera that tracks the player from a fixed side angle, for screenshots (`window.__streetball.trackCamera`).

**Tested (seen myself):**
- `npm test`: 46/46 pass. 8 are new gait tests: stride grows with speed, a planted foot moves at exactly the body speed, walking always has a foot down while sprinting has flight, the foot cycle has no jumps, IK reaches its targets (checked with forward kinematics) and straightens for out-of-reach targets, and the springs settle.
- Electron screenshots, side-on: standing, jogging, sprinting, set point, follow-through in the air, and a hard stop. Standing feet measured exactly on the floor.
- **First run found a problem:** the jog stride was longer than the legs could reach, so one leg locked straight and the foot floated about 5 cm. I fixed it with quicker steps and a slightly lower running stance; after that, frames showed bent knees and planted feet.
- Earlier checks still pass: hand switches on both moves, facing within 1–3° of movement, fake-controller run. The perfect-three check scored in 2 of 3 runs. The animation doesn't change the shot maths (the launch is solved from the real release point), but I can't prove why the one miss happened.
- 250 fps on this PC.

**Not tested:** how it looks **in motion** (I can only see still frames), how it feels with a keyboard or controller, and laptop speed with the extra maths.

## 2026-11-27: Pushed to GitHub

**Prompt:** "i want you to push to a private repo now"

Claude created the **private** repo `IbrahimCart/streetball-moonshot` with the GitHub CLI login already on this PC and pushed `main` (steps 1–2) plus all step branches as a backup. Step 3 and later are not merged into `main` yet.

## 2026-11-27: More moves, main menu, Freestyle and ball machine (branch `step-3e-moves-menu-machine`)

**Prompt (my list):** add more moves with the right stick · main menu with 2v2, 3v3 and freestyle · ball machine in freestyle that passes when "A" is pressed (when the ball isn't in your hands), previous ball disappears · ball doesn't line up with the player's hands when dribbling while moving · speed boost when running out of a right-stick move in either direction · the move should match the flick direction and which hand has the ball.

**What happened:**
- **Four new moves** (keyframed like the others, in `src/sim/moves.js`): hesitation (rise up tall with a high hang dribble, then attack), in-and-out (fake the cross, push it back out), between the legs (split stance, low bounce through the middle) and spin (pull the ball round the hip and turn a full circle). There are now six.
- **Direction-based moves:** a right-stick flick (or arrow key) is turned into the player's own frame and mirrored for the ball hand: forward = hesitation, toward the other hand = crossover, toward the ball hand = in-and-out, back-diagonals = behind the back / spin, straight back = between the legs. C/B and LB/RB still do crossover / behind the back directly.
- **Speed boost:** if you keep moving as a move finishes, top speed goes up to +35% and acceleration rises, fading over about 0.9 s.
- **Ball in the hand:** the dribble now follows the real position of the dribbling hand after the body is posed, so the ball touches the palm at the top of every bounce and lands slightly ahead when running. Moves blend from the starting palm into their path and back into the finishing palm.
- **Main menu** (`src/menu.js`): Freestyle, 2v2 and 3v3 (the last two greyed out "coming in step 4"). Mouse, keyboard or controller. Esc / Menu button returns to it.
- **Ball machine** (`src/ballMachine.js`, pass maths in `src/sim/pass.js`): a code-made machine by the baseline that turns to face you. A / E without the ball makes the old ball vanish and fires a pass from the tube that leads you if you're running. The catch range is a bit wider for these passes. The ball passes through the machine (it has no collision).

**Tested (seen myself):**
- `npm test`: **78/78** pass. New: all six moves start in the right hand, end in the right hand (same or other), bounce on the floor and blend in and out; between the legs passes low through the middle; flick-direction choice for both hands; passes arrive at chest height within 10 cm (checked with the real ball physics), lead a running receiver and stay under the rim; A/B/Menu/D-pad fire once per press.
- **The first test run caught two problems:** in the spin, the ball passed too close to a leg as it changed hands, and between the legs it was too high in the middle. I reshaped both paths, and the tests then passed.
- Electron, scripted:
  - All six flick directions picked the intended move in the game.
  - Screenshots of each move mid-move look right.
  - Jogging, the ball stays within 9 cm of the palm near the top of each bounce.
  - The machine pass was caught, and pressing again while holding the ball did nothing.
  - Running out of a crossover peaked at 6.14 m/s vs 4.60 normal, with no boost when the stick was let go.
  - The menu screenshot shows the three modes.
  - Earlier checks still pass (facing, stick angles, fake controller, hand switches), and the perfect three went in.
  - 250 fps.

**Not tested:** a real controller, how the moves and boost feel at full speed, and choosing menu items with a real keyboard or controller (only screenshots and scripted starts).

## 2026-11-29: Web version (branch `step-3f-web-build`)

**Prompt:** "can this be turned into something that can be played on a website?" Claude explained the options (itch.io, Netlify/Cloudflare Pages; GitHub Pages needs a public repo on a free account), and I said "yes" to building and testing it locally first, with nothing uploaded.

(Before this I said "Push this branch", and `step-3e-moves-menu-machine` was pushed to the private repo.)

**What happened:**
- `scripts/build-web.mjs` (`npm run build:web`) builds a self-contained `web/` folder with no new packages:
  - It copies `index.html`, the game code, and only the 4 Three.js files the game uses (plus Three.js's MIT licence) into `web/vendor/three/`.
  - It points the import map at them and recomputes the import map's SHA-256 hash in the security policy, so the page keeps the same strict rules.
  - It never deletes anything, and stops if `index.html`'s own hash doesn't match.
  - The result is 2.34 MB.
- `npm run serve:web` serves it on 127.0.0.1:8001, reachable only from this PC.
- A dev-only switch (`STREETBALL_PAGE=web/index.html`) lets the scripted checks load the web build in the game window at full speed. The installed app ignores it.

**Tested (seen myself):**
- **In the Claude Browser pane (a real browser tab):** the menu loads with no console errors, clicking Freestyle starts it, and an arrow key started a crossover. Q switched quality and saved it to the browser's storage, and Esc returned to the menu. The pane was hidden, so it ran at about 4 fps; that tells me nothing about speed in a normal browser.
- **The web build's files at full speed (the game window loading `web/index.html`):** confirmed it used the copied Three.js files. Machine pass caught, ball within 9 cm of the palm, boost 4.60 → 6.14 m/s, hand switches, fake-controller run, and the perfect three went in. One run was throttled to 3 fps (probably the window was hidden) and gave junk numbers; two reruns at 250 fps passed.
- `npm test` 78/78. The normal desktop page still loads with its desktop bridge.

**Not tested:** frame rate in a normal visible browser, Firefox/Safari, phones (there are no touch controls), and any real hosting site, since nothing has been uploaded.

## 2026-11-29: Hand mode in Freestyle (branch `step-3g-hand-mode`)

**Prompts:** I first said to wait until step 4, then changed my mind: "actually add the hand gestures as a toggle on/off right now so it can be used in the freestyle mode". When Claude asked how to get my Air Orchestra code, I said "you have permission to access the air orchestra folder so access it and do what needs to be done". I asked what the package and model were for, then approved installing `@mediapipe/tasks-vision` 0.10.14 (the version Air Orchestra uses) and downloading `hand_landmarker.task`. I also asked whether this works on the website (it does, see below).

**What happened:**
- **Air Orchestra:** Claude only read the folder (no git, no changes) and copied `src/hands.js` and `src/gestures.js` into `reference/`. Air Orchestra loads MediaPipe and the model from the internet each time; this game blocks the internet and must run offline, so they had to live in the project.
- **Installed and downloaded:**
  - `@mediapipe/tasks-vision@0.10.14`, pinned exactly (Google, Apache-2.0, no dependencies).
  - `vendor/mediapipe/hand_landmarker.task`: 7,819,105 bytes, the exact size Google's server listed beforehand. SHA-256 is in `vendor/mediapipe/NOTICE.md`.
  - `npm audit` now shows 6 moderate warnings. They are all one new `minimatch` advisory inside electron-builder's installer toolchain, not in the game or MediaPipe. npm's fix would downgrade electron-builder, so it's left for step 8.
- **Import map:** added `@mediapipe/tasks-vision` and recomputed its CSP hash. The web build copies MediaPipe (SIMD build only) and the model, and is now about 20 MB.
- **Code:**
  - `src/sim/handGestures.js` keeps Air Orchestra's pinch ratio and on/off thresholds, and adds fist and finger counting. It's the swap point for a trained model.
  - `src/sim/handInput.js` turns hands into the same inputs as the keyboard and controller:
    - left hand = joystick around a calibrated centre, and pushing far = sprint;
    - right-hand pinch hold/open = shoot;
    - right-hand swipe = right-stick flick;
    - right-hand fist = pass;
    - smoothing, a short grace period if tracking blips mid-pinch, and one swipe per swipe.
  - `src/handMode.js` holds the camera and tracker code adapted from Air Orchestra, changed to load locally, track two hands and draw a mirrored preview.
  - Toggle with H or the Hands button; G re-centres. A small delay is taken off hand-mode shot releases so the meter timing feels the same.
  - The camera starts only when hand mode is switched on, and stops when it's switched off.

**Tested (seen myself), without the camera:**
- `npm test` 88/88. The 10 new tests use fake hands: gestures read correctly, pinch on/off thresholds, left/right split, the joystick with calibration and sprint, pinch to shoot, a blip not firing the shot, one flick per fast swipe with slow moves ignored, a moving pinch not counting as a swipe, and a fist giving one pass.
- **In Electron, desktop and the web build:**
  - MediaPipe and the model load from the game's own files (about 0.2–0.8 s, GPU) under the strict security policy and find 0 hands in a blank image. One detection takes about 5 ms after a one-off 0.3 s warm-up.
  - Fake hands fed through the real input path made the player run 2.7 m forward, a right swipe gave an in-and-out (ball in the right hand), pinch-then-open fired a shot, and a fist fetched a machine pass that was caught.
  - A screenshot shows the preview with both skeletons, the joystick circle and the pinch dot.
- The smoke script went wrong twice before the final run. Both times its fake hand jumped across the picture in one frame right before the swipe, which the game correctly read as a swipe the other way. I fixed the script.

**Not tested:** a **real camera and real hands**, since Claude doesn't use my camera. That covers how well tracking holds up, whether the swipe and pinch thresholds feel right, the calibration, the camera permission prompt (in Windows too), and frame rate with the camera running.

## 2026-11-29: Settings screen, camera status, face the rim (branch `step-3h-settings`)

**Prompt:** "When I turn on hands, it shows a black camera screen on the bottom left that says no camera detected. How will I know when it is detected and how do I make it detect? Also, implement a settings screen that has everything that you can change in the settings... keybinds and cameras and graphics... Also... after I stop moving for my player to look at the rim"

**What happened:**
- **The camera problem:** the black preview meant the camera opened but sent a black picture, so no hands could be found. The old status line ("No hands in view") didn't say that.
  - The usual causes are a covered lens or privacy switch, another app holding the camera, or Windows' default being a virtual camera.
  - Hand mode now measures the picture's brightness and names the camera. The status line has a coloured dot and says which case it is: starting, waiting for a picture, checking, **picture is black** (with what to try), camera OK but no hands, or tracking (which hands, and pinch).
  - Busy-camera and missing-camera errors are worded more clearly.
- **Webcam picker** (Settings > Hand camera, with a Refresh button). Changing it restarts the camera if hand mode is on. If the chosen camera is unplugged, it falls back to the default.
- **Settings screen** with six tabs:
  - **Keyboard:** all 19 actions rebindable.
  - **Controller:** 9 buttons rebindable, plus dead zone and vibration.
  - **Hand camera:** device, mirror, preview, re-centre, movement distance, swipe speed, pinch sensitivity and shot-timing compensation.
  - **Graphics:** quality, resolution, FPS counter, fullscreen.
  - **Game camera:** starting view, field of view, follow distance and height.
  - **Gameplay:** face the rim, shot meter, help line.
  - Every tab has "Reset this tab". Mouse, keyboard (Tab/Enter/Esc) and controller (D-pad, A, B; left/right adjusts sliders) all work. A key or button can only be bound to one action; binding it elsewhere frees the old one. The help line is built from the current bindings.
- **One set of settings rules** (`src/sim/settingsCore.js`): defaults, allowed ranges, validation, and carrying over the older settings file. Electron's main process loads the same module. Hand mode is never saved as "on", so the camera only starts when you switch it on.
- **Face the rim:** once you stop moving (and aren't mid-move), the player turns to face the basket a little slower than a normal turn, so it reads as squaring up. It can be switched off in Settings > Gameplay.
- Scripted smoke runs now save settings to `.userdata/smoke/`, so tests never change my settings.

**Tested (seen myself):**
- `npm test` **94/94**. New: settings defaults, keeping valid values, clamping and dropping bad ones, carrying over old files, one key/button per action, key names, game buttons following bindings while menus keep A/B/D-pad, the dead-zone setting, and detecting a held button for rebinding.
- **The first run caught a bug:** the controller code returned two `right` fields (stick amount and menu press), and the second wiped out sideways stick movement. It's fixed and the stick tests pass again.
- **Electron, scripted:**
  - The menu opens Settings with all six tabs (19, 11, 9, 4, 4 and 3 rows).
  - Clicking Shoot and pressing J rebound it: Space no longer shot, J charged and fired, and the help line said "hold J to shoot".
  - Esc closed Settings. Low quality and hiding the FPS counter applied immediately.
  - Walking left the player faced −86°; after stopping it turned to 172°, the rim's direction.
  - With a **fake camera** (a drawn canvas, not my webcam): a black picture gave the red "picture is black" message, a grey picture gave "Camera OK … show both hands", and switching off gave "Hand mode is off".
  - Screenshots of all six tabs look right.
  - All earlier checks still pass (hand mode with fake hands, machine pass, boost, controller, perfect three, facing), on the desktop and the web build.

**Not tested:** my real webcam (why mine showed black is still unknown until I try the new status line and picker), a real controller in the settings screen, and choosing camera names (Windows only shows them after the camera has been allowed once).

### Follow-up: the Logitech camera didn't appear in the picker

**Prompt:** "its detecting my elgato as a camera but not seeing my logitech camera that i also have connected"

- **Cause:** browsers hide the real camera list until a camera has been opened on the page. Claude listed the cameras in the game without switching any camera on, and it saw exactly one nameless camera with no ID. So the picker could only offer the default, which on my PC is the Elgato.
- **Fix:** Settings > Hand camera has a **"Find my cameras"** button. It opens the camera for a moment (only when I press it), stops it right away, and re-reads the list with names. A note explains when the list is hidden and how many cameras were found. If hand mode is already on, the full list shows straight away. Nameless entries are no longer listed.
- **Tested with a fake camera list (not my cameras):** before, only "Default camera" plus the hidden-list note. After Find, "Elgato Cam Link 4K" and "Logitech BRIO" appeared ("2 cameras found"). Picking the Logitech saved it, and hand mode then asked for exactly that camera (`deviceId: exact`).
- My first run of that test hung because the fake camera's picture never changed, so it sent no frames. I fixed the test.
- `npm test` 94/94.

**Not tested:** my real Elgato and Logitech.

### Follow-up: "Still not listed", then the real cause

- I said "Still not listed": after "Find my cameras" the dropdown showed only Default + the Elgato.
- With my yes, Claude ran read-only Windows device queries. The Logitech is an **HD Pro Webcam C920** on Logitech's own old driver (1.4.40.0), and the Elgato is a **Game Capture HD60 S** capture card.
- Claude's first guess (the C920 only shows through Windows' older DirectShow interface) was **wrong**. A test run that opened the default camera to unlock the list also **hung**; the default is the HD60 S, which stalls without an HDMI signal. Claude stopped it, removed the DirectShow switch, and added a watchdog so stuck test runs always quit.
- **Real cause, found by logging:** Electron reports the page's origin as `app://game/` with a trailing slash, and my check compared it to `app://game`. So the game always told Electron "don't show camera names", and the list stayed hidden. That's a one-character bug. After the fix, the game lists all three cameras (HD60 S, C920, OBS Virtual Camera) without opening any. Microphones stay hidden.
- **Also:**
  - "Automatic" now picks the first **real webcam**, skipping capture cards and virtual cameras (`src/sim/cameraPick.js`, 5 tests). The picker labels them "(capture card)" / "(virtual camera)".
  - Opening a camera has an 8-second limit, and a stream that answers late is closed.
  - On a **website** (where the browser hides names until you allow the camera), hand mode opens the default first, then switches to the real webcam and closes the capture card.
- I confirmed: **"camera works"**.
- **Tested:**
  - `npm test` 99/99.
  - My real dropdown, with nothing opened: Automatic | Game Capture HD60 S (capture card) | HD Pro Webcam C920 | OBS Virtual Camera (virtual camera), "3 cameras found".
  - Fake-camera checks: picking the Logitech asks for exactly it, and Automatic skips the capture card. In website mode it opened the default, switched to the C920, and closed the capture card.
  - The hand-mode check passed. One run missed the fist pass, and two reruns caught it: a timing fluke in the test.

## 2026-11-29: The game goes public on GitHub Pages

**Prompts:** "is th website live" (no, nothing had been uploaded) · "can it be hostred on github" · Claude gave three options (a separate public repo with only the site, making this repo public, or GitHub Pro via the Student Pack) · "option 2 better" · Claude listed everything that becomes public (all code and history, my git email on every commit, LOG/CLAUDE.md, the Air Orchestra reference files) and asked · "yes but name it moonball".

**What happened:**
- Committed the camera fixes first, so the published version has them.
- `scripts/publish-web.mjs` (`npm run publish:web`) rebuilds the web version, copies it into a small separate checkout in `.publish/` (gitignored), and pushes it to the `gh-pages` branch, with a `.nojekyll` file so GitHub serves files as they are. Without `--yes` it only prints what it would do. It never deletes anything.
- Renamed the repo `streetball-moonshot` → **`moonball`**, pushed the latest branches (`step-3f-web-build`, `step-3g-hand-mode`, `step-3h-settings`), made the repo **public**, and published the build of `step-3h-settings` (32d18f7). `main` still only has steps 1–2; nothing was merged.
- The game itself was still titled "Streetball Moonshot" inside (renamed next, below).

**Tested (seen myself):**
- The pushed hand model and tracker are byte-for-byte the local files.
- GitHub Pages built it at **https://ibrahimcart.github.io/moonball/**:
  - The page returns 200.
  - The model (7,819,105 bytes), the tracker's wasm (9,423,986 bytes, served as `application/wasm`) and Three.js all load.
  - In a browser tab, the live page loads with no console errors, Freestyle starts, and the hand tracker loads from the site (2.7 s, GPU).

**Not tested:** the live site with a real camera or controller, frame rate in a normal visible browser window, other browsers, and phones (no touch controls).

## 2026-11-29: The game is now called Moonball (branch `step-3i-moonball-name`)

**Prompt:** "rename it now"

- Every visible name is now **Moonball**: the window and page title, the HUD title, the menu heading ("Moon" + orange "ball"), the lettering in the court's centre circle (MOONBALL), and the app name in `package.json` (name `moonball`, productName `Moonball`, which the installer in step 8 will use). The README and CLAUDE.md titles changed too.
- Internal names stay: the project folder `D:\streetball`, the `STREETBALL_*` test variables, `window.__streetball`, and the settings storage key. So nothing breaks and saved settings carry over.
- **Tested:** `npm test` 99/99. Electron screenshots show "Moonball" on the menu and HUD, `document.title` is "Moonball", and a close-up of the court reads MOONBALL.
- Not yet on the live site; that needs a publish.

### Follow-up: 'Coming soon'

**Prompt:** "publish it but first make the 2v2 and 3v3 mode have coming soon instead of 'step 4'"

- The 2v2 and 3v3 menu entries now say **Coming soon** (branch `step-3j-coming-soon`). Checked in Electron: the menu reads 2v2: Coming soon / 3v3: Coming soon.

### Portfolio card updated

**Prompt:** "Add it to my artifacts 490 portfolio site, which is ibrahimcart.github.io and update the week three moonshot card". Claude drafted the text and I said "publish it" (after the Coming soon change).

- Through the GitHub API (no copy of the portfolio on my PC), Claude changed only the Moonshot entry in `projects.js` of `IbrahimCart.github.io`, keeping my original Air Orchestra text below the update, as the portfolio's rules require:
  - title "The Moonshot: Moonball";
  - Live demo → https://ibrahimcart.github.io/moonball/ and repo → https://github.com/IbrahimCart/moonball;
  - tags JavaScript, Three.js, Electron, MediaPipe, Computer Vision;
  - an "Update, Nov 29" paragraph at the top;
  - the week 3 result (now Done).
- Commit `2d04929` on the portfolio's `main`. Before uploading, Claude checked that the file is valid JavaScript and that all 5 cards are still there.
- **Checked live:** the portfolio loads with no console errors, the Moonshot card data shows the new title and Live demo link, and Moonball's menu says Coming soon.
- Not changed: weeks 4–5 of the card still describe the old Air Orchestra plan, and the portfolio's own LOG.md has no entry for this yet.

## 2026-12-06: Hand camera uses the full 16:9 picture (branch `step-3l-wide-hand-camera`)

**Prompt:** "make the camera fov wider to fit a full 16 by 9 aspect ratio", then "like the actual cv camera"

- First session on the new PC. Claude checked that the local copy and GitHub match (`step-3k-new-pc`, commit `3e68c4c`) and that the camera work from Nov 29 is all there.
- Hand mode used to ask the webcam for 640×480. That's 4:3, so most webcams cut the sides off their 16:9 picture. It now asks for 1280×720 at 16:9 (`src/handMode.js`). A camera that can't do that still opens at whatever it can, because these are "ideal" requests, not hard ones.
- The preview box in the corner is now 16:9 (256×144 instead of 256×192, `src/style.css`), so the picture isn't cropped and the hand dots still line up with the video.
- **Tested:** `npm test` 99/99.
- **Tested by me:** I ran it locally in Electron with my webcam and it works. (`npm start` was blocked by PowerShell's script setting on the new PC; `npm.cmd start` works.)
- **Not tested:** the browser/website version, which isn't published yet. One thing to watch: the joystick and swipe distances are measured in picture widths, so with a wider picture, left/right moves may need a bit more arm movement. Settings > Hand camera > sensitivity can make up for it.

## 2026-12-06: Step 4a, 2v2 and 3v3 against AI (branch `step-4a-team-games`)

**Prompt:** "okay now i want to add the team game modes". Claude asked about scope and rules. I picked "Playable games first", and for the rules I said: "for the 3v3 make it streetball to 21, but the 2v2 make it make it take it to 21".

- **2v2 and 3v3 are playable from the menu** (no longer "Coming soon"). You're locked to your own astronaut; your teammates and the other team are AI.
- **Rules** (`src/sim/teamRules.js`, unit-tested):
  - 3v3 is streetball to 21: after a basket, the other team gets the ball.
  - 2v2 is make it, take it, to 21: the team that scores keeps the ball.
  - Baskets are worth 2 or 3.
  - After a steal or defensive rebound, the ball has to be taken back past the 3-point line. A basket scored without taking it back doesn't count, and the other team gets the ball.
  - After every basket, the ball is checked at the top.
  - The score panel shows you–them and whose ball it is.
- **AI** (`src/sim/teamAI.js`, unit-tested; `src/team.js` turns it into stick input):
  - AI players use the same movement, dribbling and shot meter as you. Each AI shooter lets go of the meter near the green zone, with a spread based on its skill.
  - With the ball, the AI takes it back if needed, drives at the rim around its defender, shoots when open or close, passes to a more open teammate (you included), and doesn't hold the ball forever.
  - Off the ball, it spreads to the wings, corners and top.
  - On defense, each AI stays between its man and the hoop, reaches for steals, and jumps to contest shots.
  - The nearest player on each team chases rebounds and loose balls.
- **Teams:** your team wears white and orange, the other team navy and blue. Every astronaut has its own visor colour, number and body size.
- **New controls** (all can be changed in Settings):
  - E / controller A: pass (to the teammate you're facing or pushing toward), or call for the ball when a teammate has it.
  - 1 / 2: pass to, or call, Teammate 1 / 2.
  - X / controller B: steal on the ball handler, or block a shot just after it's released.
  - Hand mode: a fist passes.
  - Contested shots are less accurate.
- **Smoke runs:** long scripted Electron checks stopped drawing when the window was covered by other windows (0 fps). For smoke runs only, `main.js` now keeps drawing (`backgroundThrottling` off and `disable-backgrounding-occluded-windows`). The real game is unchanged.
- **Tested:**
  - `npm test`: 116/116 (17 new).
  - Electron 3v3 smoke check (`tests/smoke/team-check.js`, 25 s, you standing still): my pass reached Teammate 1; then 3 shots, 9 changes of ball holder, score 2–0; the ball never had two holders; 75 fps. The screenshot shows all six astronauts, the score panel and the new help line.
  - 2v2: 4 players, the pass reached my teammate, 3 shots, score 0–2.
  - The Freestyle smoke check still passes.
- **Tested by me:** I played it and the game mode works. I sent a list of things to add (next entry).
- **Not tested:**
  - a full game to 21 and the end screen;
  - steals and blocks by me;
  - how fair or hard the AI feels.
- **Not done yet:** the rest of step 4, each on its own branch:
  - teammate orders (R/T + 1/2, double-team, screens, cuts) with speech bubbles;
  - the "Teammate 1/2" labels over heads;
  - the team-pick roster menu.

## 2026-12-07: Feedback round on the team games (steps 4b–4h, one branch each)

**Prompt:** After playing, I said the game mode works and listed what to add:
- a contest system with hands up on the right stick;
- the contest % shown at the top;
- reach steals on passes and on moves that expose the ball;
- out of bounds;
- passer and receiver syncing up on passes;
- resuming after Esc;
- green releases that still miss;
- a shot clock.

### 4b: Green means bucket (branch `step-4b-green-shots`)
- **Why greens missed:**
  - Shooting while sprinting, or with any player within 1.3 m, added random spread even to perfect releases.
  - The ball also picked up 15% of the shooter's running speed after it left the hand.
- **Now:** a release in the green goes in, unless a defender contests it. Then the contest is roughly the chance the shot gets knocked off line (80% at a full contest). Timing, skill, moving and the contest still spread shots outside the green. The momentum carry is gone.
- **Tested:** `npm test` 118/118. New tests:
  - 75 open green shots from 5 spots (edges and centre of the green, sprinting, weak shooter) all go in.
  - Contested greens from one spot: 40/40 go in at 0%, at least 26/40 at 20%, at most 20/40 at 100%.

### 4c: Contests and hands up (branch `step-4c-contests`)
- **Hands up:** hold the right stick up (keyboard: hold ↑) without the ball. Both arms go high, and you move 20% slower while they're up.
- **AI hands up:** an AI defender puts its hands up on the ball handler when the handler rises to shoot or gets near the rim, and also right after a nearby shot.
- **Contest maths** (`src/sim/contest.js`, unit-tested):
  - Each defender counts by distance, hands (up = full strength and reaches 2.4 m; down = 40% strength, 1.7 m), whether they face the shooter, and a jump with hands up.
  - The best defender counts fully and a second one adds 30%. It's capped at 95%.
  - When you're close to the ball handler, you turn to face them so your contest counts.
- **Contest banner:** after every shot in a team game, a banner at the top shows whose shot it was and "Open / Contested / Heavily contested · N%". Green is good for you, red is bad (your shot heavily contested, or their shot left open).
- **Tested:**
  - `npm test` 123/123 (5 new).
  - Electron (`tests/smoke/contest-check.js`): a wide-open green shot read "Open · 0%". The same shot with the AI defender 0.7 m in front, hands up, read "Heavily contested · 85%". Holding hands up without the ball set your hands-up flag.
  - A screenshot shows the hands-up pose.
- **Not tested:** with a controller (right stick up), by hand.

### 4d: Reach steals on passes and exposed moves (branch `step-4d-reach-steals`)
- **Tipping passes:** press steal (X / B) while a pass goes by within about 1.4 m and below head height, and you can tip it. The ball pops up near you and anyone can grab it.
- **Steals during moves:** a dribble move that swings the ball out in front of a defender is now easier to steal from (×1.8). A move that keeps the ball tucked stays hard (×0.4). The steal chance is now measured from the ball, not the ball handler's body.
- **Reach:** every steal attempt shows a one-arm reach. A missed reach locks out the next one for 1.2 s, so spamming steal doesn't work.
- **Standing steals:** I lowered the base chance on a standing ball handler (it was 7/12 in the first check, too easy).
- **AI:** defenders reach for passes going past them and jump on exposed moves.
- **Checks:** `team.counts` now counts tips, steals and blocks per team.
- **Tested:**
  - `npm test` 126/126 (3 new).
  - Electron (`tests/smoke/reach-check.js`): 12 passes thrown right past you while you press steal gave 9 tips. 12 steal attempts on a standing ball handler 0.8 m away gave 4 steals.
- **Not tested:** steals during exposed moves in Electron (only the unit tests check that moves raise or lower the chance).

### 4e: Passer and receiver sync up (branch `step-4e-pass-sync`)
- **Steering:** a pass in the air now steers to where the receiver will be when it arrives (`steerPass` in `src/sim/pass.js`, unit-tested), so it doesn't fly past someone who changes direction. A tipped pass stops steering.
- **Passer:** squares up to the receiver and pushes the ball out from the chest with both hands.
- **Receiver:** gets hands out while the pass is coming. An AI receiver steps toward the ball instead of drifting away.
- **Tested:**
  - `npm test` 127/127 (1 new: a pass planned for a receiver running right still reaches him when he runs left).
  - Electron (`tests/smoke/pass-sync-check.js`): 10/10 passes caught while you sprint one way and turn around mid-pass.
  - My first two versions of that check counted 0. The first gave the teammate the wrong kind of player object, so no pass was thrown. The second checked only at the 1.5 s mark, and by then you no longer had the ball. Why you lost it isn't tracked down.
- **Not tested:** how it looks and feels by hand. Passes thrown to someone running away can come in as a high lob.

### 4f: Out of bounds (branch `step-4f-out-of-bounds`)
- **When it's out:** beyond the sidelines, the baseline, or the half-court line (the top of the half court). The ball is out when it lands outside the lines or hits the fence. A player is out when they step out holding it.
- **Who gets it:** the team that touched it last loses it (pass, shot, tip, steal, block or pickup; a rim doesn't count as a touch). The other team checks it at the top, with no take-back needed. A message says who stepped out and whose ball it is.
- **AI:** AI players now keep their targets inside the lines.
- **Rules:** `isOut` and `outOfBounds` in `src/sim/teamRules.js`, unit-tested.
- **Tested:**
  - `npm test` 129/129 (2 new).
  - Electron (`tests/smoke/out-of-bounds-check.js`): you over the sideline with the ball gave "Out of bounds: you stepped out · their ball". A loose ball rolled over the baseline after their check gave "Out of bounds · your ball".
  - That check found a bug, now fixed: the team checking the ball at the top wasn't recorded as the last touch.
- **Not tested:** by hand; a missed shot bouncing out off the rim.

### 4g: Shot clock (branch `step-4g-shot-clock`)
- **12 seconds**, the streetball / 3x3 standard, shown in a box under the score (red at 5 and under).
- **When it runs:** while the offense has the ball or it's loose. It pauses while a shot is up.
- **Resets:** every change of possession, a basket, an out of bounds, and an offensive rebound after the shot hit the rim.
- **Running out:** "Shot clock violation", and the other team checks it at the top.
- **AI:** shoots when there are under 2.5 s left (even before taking it back).
- **Rules:** `tickClock`, `resetClock` and `shotClockViolation` in `src/sim/teamRules.js`, unit-tested.
- **Tested:**
  - `npm test` 131/131 (2 new).
  - Electron (`tests/smoke/shot-clock-check.js`): you holding the ball at the top with everyone kept away: about 3 s in, the box showed 9. At 12 s: "Shot clock violation · their ball", their ball, clock back to 12. The screenshot shows the box under the score.
- **Not tested:** the offensive-rebound reset in Electron (unit tests cover the rules; the rim flag is set from the ball's rim hits).

### 4h: Pause and resume (branch `step-4h-pause-resume`)
- **Pausing:** Esc (or the controller's Menu button) mid-game now pauses. The menu shows **Resume** first, already selected.
- **Resuming:** Esc again, Enter, Menu or B goes straight back, with the score, the shot clock and everyone's positions as they were. The game is frozen while paused.
- **New game:** picking a mode still starts a fresh game.
- **After a game ends:** the menu has no Resume.
- **Tested:** Electron (`tests/smoke/pause-check.js`): Esc → menu with Resume shown and selected → Esc → same 3v3, score still 5–0, shot clock unchanged while paused. After a finished game, Resume is hidden. The screenshot shows the paused menu.
- **Not tested:** with a controller.

### 4i: Pass lanes (branch `step-4i-pass-lanes`)
- **Problem:** rerunning the 3v3 check after 4h, my opening pass ended up with Opponent 1 in both 3v3 and 2v2. Three causes:
  - any player within 0.85 m could grab a pass once it was 0.3 s old (body catches);
  - the nearest defender treated a pass in the air as a loose ball and ran at it;
  - AI defenders reached for passes very eagerly.
- **Now:**
  - Only the receiver can catch a pass in the air. Others have to tip it with a reach, or wait until it's missed.
  - Defenders only chase balls that are actually loose.
  - AI defenders reach for passes within about 1 m, less often, and not in the first 0.18 s after the release.
- **Tested:**
  - Opening pass from the check: before the fix it was stolen in 3 of 5 runs, then tipped in 3 of 6, then 6/6 reached my teammate.
  - The 25 s 3v3 check: pass to Teammate 1, 7 shots, score 2–0, never two holders.
  - My own tips on passes thrown right past me: 4/12 (9/12 in the 4d check). That's probably because passes now start higher and further out from the passer (4e), so the ball is elsewhere when I reach.
  - `npm test` 131/131.
- **Not tested:** whether AI defenders still tip enough passes in real games.

## 2026-12-07: Second feedback round (steps 4k–4m, one branch each)

**Prompt:** "when the other defenders' hands are up, there is a contest percentage, but the contest doesn't really reflect the green window size when timing the jump shot and when I green a jumper I still miss a green timed jump shot." I also asked for the reach (steal) on X on Xbox / square on PlayStation. While Claude was working, I added: "There is also no rebound animation or button to press to get a rebound... I just want an ability to jump for the rebound with triangle or Y."

### 4k: The contest shrinks the green; green always goes in (branch `step-4k-green-window`)
- **Before:** a contested green had a hidden chance of being knocked off (up to 80%), so a green on the meter could still miss.
- **Now:** the contest **shrinks the green zone on the meter**, live while you rise, down to a quarter of its size at a full contest (`greenHalf` in `src/sim/shooting.js`). Anything released inside the green you see goes in, contested or not. The contest banner also shows "green window N%".
- **Second cause of greens missing:** the release was graded one frame after you let go (the meter fills about 2% per frame), so a release at the edge of the green could count as late. Now it's graded at the value the meter last showed.
- **Tested:**
  - `npm test` 132/132. New: green releases right up to the edge of the shrunk green go in at 30%, 70% and 100% contests. A release that's green when open isn't green under a full contest.
  - Electron (`tests/smoke/green-check.js`): 10 jumpers released on the frame the drawn meter reached the middle of the green, 5 open and 5 with a hands-up defender in my face. All 10 were graded perfect and all 10 went through the hoop (contest 92% on the guarded ones). The drawn green was 9.2% of the meter open and 2.9% guarded.
  - Getting the check to run took four tries, all problems in the test script: it was too short, a basket's re-check took the ball, possession made later baskets not count, and my parked defender stole the ball.
- **Not tested:** by hand.

### 4l: Steal on the shoot button (branch `step-4l-steal-on-x`)
- **Change:** in team games, the shoot button steals and reaches when you don't have the ball (X on Xbox, □ on PlayStation, Space on keyboard), like 2K. With the ball it still shoots. B and the keyboard X key still steal as well.
- **Tested:**
  - `npm test` 133/133 (new: the controller reports a press of the shoot button).
  - Electron: pressing Space without the ball next to their ball handler made me reach (reach timer 0.34 s) and didn't start a shot.
- **Not tested:** with a real Xbox or PlayStation controller.

### 4m: Rebound jump on Y / triangle (branch `step-4m-rebounds`)
- **Asked:** a ball that falls onto you counted as yours, with no animation. Add a jump for the rebound on Y (triangle).
- **Change:**
  - **The jump:** Y (△ on PlayStation, Z on the keyboard, rebindable in Settings) jumps about 0.9 m when you don't have the ball. Both arms go straight up and the legs extend.
  - **Grab height in team games:** standing, you only grab a ball about waist high (1.15 m). A ball overhead needs the jump, which reaches up to about 2.9 m at the top. The receiver of a pass still catches it at the chest. Freestyle is unchanged.
  - **AI and contests:** AI players jump on their own for a ball coming down near them. The contest/block jumps now also show arms up.
  - **Rising shots:** a shot on its way up can't be grabbed out of the air (blocks still go through the block roll).
  - The pure rules are in `src/sim/rebound.js`.
- **Tested:**
  - `npm test` 138/138 (new: `tests/rebound.test.mjs`, and Y reports a press).
  - Electron (`tests/smoke/rebound-check.js`), with a ball dropped from 3 m over a player:
    - **Standing still:** it became yours only at 1.13 m.
    - **Pressing jump as it fell:** grabbed at 2.60 m, 0.61 m up, arms up.
    - **An AI player alone under it:** jumped (0.55 m) and grabbed it at 2.54 m.
  - Electron, a screenshot mid-jump: both arms straight up, feet off the floor.
  - Electron, 45 s of AI play: loose-ball grabs at 0.5, 2.1 and 2.0 m. `team-check` still has no double holders.
- **Not tested:** with a real controller, and how the timing feels in a real game.

## 2026-12-07: Third feedback round (steps 4n–4q, one branch each)
Prompt (summary): 3v3 should be full court (no take-back). After choosing 2v2 or 3v3, pick Player 1, 2 or 3, each a role with its own ratings. 3v3: point guard (high shooting, playmaking, dribbling; mediocre finishing and defense), lockdown defender (very good defense, 75–80 three, bad playmaking, decent dunking), center (decently fast but slowest on the team, high rebounding and finishing, same shooting as the lockdown, good defense). 2v2: a taller shooting guard (a bit less from three, very high mid-range, good defense, decent finishing) and the same center. Movement looks slow and stiff: make it look like a real basketball player.
Answers: 2v2 stays half-court. Add layups and dunks. Both teams have the same lineup. Rework the movement in code (no downloaded animations).

### 4n: Roles, ratings and "pick your player" (branch `step-4n-roles`)
- **Change:**
  - **Pick screen:** after choosing 2v2 or 3v3, a "Pick your player" screen shows the lineup with rating bars. 3v3 is point guard, lockdown, center; 2v2 is shooting guard, center. You play the role you pick, your AI teammates take the others, and the other team has the same lineup. Matchups are role on role.
  - **Ratings** (`src/sim/roles.js`): three, mid, finish, dunk, playmaking, dribble, defense, rebound, speed. Each role has its own body (height, build), visor and number.
  - **What each rating does:**
    - **Shooting:** your rating for the shot you're taking (three, mid-range, or close) sets the green window size. The meter draws it, so 92 is about 1.2× and 77 about 0.95× an average green.
    - **Speed:** run and sprint speed.
    - **Defense:** steals, blocks, tips and contest strength.
    - **Dribble:** how hard you are to strip.
    - **Playmaking:** how hard your passes are to tip.
    - **Rebound:** jump height and reach.
    - **AI:** release accuracy follows the rating, and weaker shooters wait for more room before taking a three.
  - **Freestyle** goes back to your own astronaut (#7) with average ratings.
  - Dunk and finishing are used by layups and dunks (4o).
- **Tested:**
  - `npm test` 144/144 (new: `tests/roles.test.mjs`: lineups, the brief's ratings, green window, scales, contest strength).
  - Electron: a screenshot of the 3v3 pick screen. Clicking the Center started a game as #33 (body height 1.10). Teammates were PG and LOCK; opponents PG, LOCK and C.
  - Electron: `green-check` 5/5 open and 5/5 guarded. `team-check` had no double holders.
- **Seen, not fixed yet:** the AI rarely scores. In 60 s it took 3 forced, 95%-contested shots. To be tuned with layups and dunks (4o).
- **Not tested:** with a controller on the pick screen.

### 4o: Layups and dunks (branch `step-4o-layups-dunks`)
- **Change:**
  - **When it happens:** pressing shoot within 2.6 m of the rim does a layup or a dunk instead of a jump shot. There is no meter.
  - **Dunk:** needs a dunk rating of 70+ and a run at the rim (or being right under it). Otherwise it's a layup.
  - **The motion:** a gather step with the ball at the chest, then the jump carries you to the rim. A layup is about 0.7 m, shooting arm up for a finger roll. A dunk is about 1.1–1.2 m, both arms loaded overhead, then slammed through.
  - **Make chance:** the finishing rating (layups) or the dunk rating (dunks) against the contest, shown in the contest banner as "make chance".
    - Missed layups come off the front of the rim; missed dunks pop out off the front rim.
    - Pure rules are in `src/sim/finish.js`.
  - **AI:** goes up for the finish when it reaches the rim with a little room, or after holding it there.
  - **Freestyle:** you can dunk too (dunk rating 75 there).
  - **Bug fixed on the way:** the held-ball code was overwriting a layup's flight on the frame it left the hand.
- **Tested:**
  - `npm test` 149/149. New `tests/finish.test.mjs` flies the planned balls through the real ball physics: made layups and dunks go in from both sides and straight on, and missed ones stay out.
  - Electron (`tests/smoke/finish-check.js`, no defenders):
    - **Center:** 4/4 dunks, 97% chance, 1.20 m jump.
    - **Point Guard:** 4 layups at 64% chance, 3 graded made and all 3 went in; 1 graded missed and it stayed out.
  - Electron: screenshots mid-dunk and mid-layup.
  - Electron, 60 s of AI play: 2–4. Shots were 3 made dunks, 3 missed dunks and 1 made layup.
- **Not tested:** how it feels with a controller. Whether the AI now takes too few jump shots.

### 4p: Full-court 3v3 (branch `step-4p-full-court`)
- **Change:**
  - **The court:** 3v3 is played on a full court. The far half is the near half turned 180° about the half-court line (`src/sim/layout.js`), with a second hoop, mirrored lines, a full centre circle, a longer fence and two extra (non-shadow) floodlights. 2v2 and Freestyle stay on the half court.
  - **Who attacks where:** your team attacks the near hoop, the other team the far one.
  - **3v3 rules:**
    - Nobody takes it back. A defensive rebound or steal goes straight the other way.
    - After a basket, the team that was scored on inbounds under that hoop and brings it up. Their Point Guard (slot 1) takes it; that's you if you picked the PG.
    - The game still starts with a check at the top.
    - Out of bounds is past the sidelines or either baseline.
    - A basket only counts through the hoop your team attacks.
    - The shot clock is 24 s (was 12) so there is time to bring it up.
  - **AI and camera:**
    - AI spots, drives, defense and rebounds are worked out in the frame of the hoop being attacked, so the half-court AI works at both ends.
    - Shots, layups and dunks aim at the shooter's hoop. The ball physics checks both hoops (the far one by mirroring the ball).
    - The follow camera looks toward the hoop the team with the ball attacks.
- **Tested:**
  - `npm test` 155/155. New `tests/layout.test.mjs`: a green jumper and a made layup at the far hoop go through the far hoop in the real physics. Team rules tests now cover the full-court rules.
  - Electron: a screenshot of the full court from above.
  - Electron, 60 s of AI play (me as the idle Center):
    - Score 2–2, with 12 possession changes and steals 2/4.
    - Shots at both ends: their jumper and dunk at the far hoop (z 14–19), ours at the near one.
    - No double holders.
  - Electron: `team-check` in 2v2 (half court, 0–2) and `green-check` 5/5 open and guarded.
- **Not tested:**
  - How the camera turning around on a change of possession feels in play.
  - The far half is lit by two extra floodlights without shadows.
  - The fixed camera views (Broadcast, Wide...) still frame the near half only.

### 4q: Faster, looser movement (branch `step-4q-movement`)
- **Looked first:** a side-view strip of frames (`tests/smoke/motion-sheet.js`, jog, cut, stop, sprint).
  - **Legs:** the swing foot only lifted ~13 cm, so they slid in a long, low lunge (skating, not running).
  - **Arms:** the guard arm was stuck out straight, and the dribble arm was nearly straight.
  - **Speed:** jog 4.6 m/s and sprint 7.0 m/s felt slow.
  - **Defense:** defenders turned and ran instead of sliding.
- **Change:**
  - **Speed:** jog 5.2 m/s (was 4.6), sprint 7.8 (was 7.0), acceleration 24 m/s² (was 18), and quicker turns.
  - **Gait** (`src/sim/gait.js`):
    - About 3.6 steps/s jogging and 4.3 sprinting, with shorter ground contact.
    - The swing foot lifts up to 0.29 m at a sprint. It now lingers behind with a heel kick, then the knee drives it forward.
  - **Posture:**
    - More forward lean at speed and a bigger running bob.
    - The dribble arm keeps its elbow bent, and the guard arm sits bent across the front instead of sticking out.
  - **Defense:** defenders stay square to the man they guard and side-step or backpedal. AI does this within 4.5 m and below 4.6 m/s; you do it near the ball handler without full stick. The turn is quick but no longer a snap (`faceTarget`).
- **Tested:**
  - `npm test` 155/155. The gait test now checks stride per cycle, the reach limit and foot lift, instead of "longer ground contact at speed".
  - Electron: the motion strip before and after. After: heel kick and knee drive visible, more lean.
  - Electron: a defense strip (`tests/smoke/defense-sheet.js`). The defender faced me within 10° while sliding at 2–2.5 m/s.
  - Electron: `finish-check`. The Center went 4 dunks (3 in, 1 missed roll); the PG 4 layups (1 in, 3 missed rolls at 64%). Every result matched its roll.
  - The script now waits for the follow camera to swing back after a full-court basket.
- **Not tested:** how it feels to play. This is tuning of the code-made animation, not motion capture.

## 2026-12-07: Fourth feedback round (steps 4s–4w, one branch each)
Prompt (summary): no steal animation (reaching, playing the passing lane); no way to set a screen (hold B / circle); no box-out for rebounds when a shot goes up; jump shots still look stiff; dribble moves don't face the rim when done and sometimes drift side to side.

### 4s: Dribble moves finish in place, facing the rim (branch `step-4s-move-finish`)
- **Cause:** every move added its explosive side/forward step even with the stick let go, so a standing crossover slid you 0.3–0.5 m sideways. Squaring up to the rim only started once you'd nearly stopped.
- **Change:**
  - The burst out of a move only happens when you hold the stick (attacking out of it); a move with the stick let go stays in place.
  - With the ball and the stick let go, you turn to face the rim straight away (turn rate 11, was 7 after stopping).
- **Tested:** Electron (`tests/smoke/move-finish-check.js`): six moves from a standstill, starting 50° off the rim.
  - **Drift:** 0.29–0.54 m before, 0.00 m after.
  - **Facing:** 0° off the rim 0.6 s after each move, both before and after.
  - `npm test` 155/155.
- **Not tested:** with a controller in a real game.

### 4t: Steal lunge and playing the passing lane (branch `step-4t-steal-reach`)
- **Before:** a steal only swung the right arm out for 0.35 s, easy to miss.
- **Change:**
  - **Steal (yours and the AI's), 0.42 s:**
    - A step at the ball (+2.4 m/s, capped at 5).
    - The arm on the ball's side stabs out and swipes down and across, while the other arm goes back for balance.
    - The body bends at the waist and gets low, then recovers.
    - Same for tipping a pass.
  - **AI passing lanes:** an AI defender whose man is one pass away (1.5–7.5 m from the ball) steps into the line between the ball and their man, with the arm on the ball's side held out in the lane (`deny`).
- **Tested:**
  - Electron (`tests/smoke/steal-sheet.js`): 8 frames of a steal from the side. The arm reaches and swipes, and the body bends into it and recovers.
  - Electron: a 2v2 Broadcast shot of our Center sitting in the lane between their ball handler and their Center, arm out (`deny=-1`).
  - `npm test` 155/155.
- **Not tested:** whether denial changes how often the AI passes or gets picked off.

### 4u: Set a screen (branch `step-4u-screens`)
- **Change:** hold B / ○ (keyboard X, the steal key) while a teammate has the ball to set a screen where you stand.
  - **Pose:** you're planted, feet wide and square, sitting down into it, forearms crossed over the chest.
  - **Contact:** against an opponent you hold your ground (they get pushed, not you). A defender who runs into it is hung up for 0.7 s at 30% speed.
  - **AI ball handler:** with a teammate screening within 4 m, it comes off the screen, brushing past on the far side from its defender.
  - On defense the button still steals.
- **Tested:**
  - Electron (`tests/smoke/screen-check.js`): as the Center, beside the defender of our AI PG, who then drives.
    - **With the screen:** the defender ends 1.48 m behind the handler, hung up, and I moved 0.05 m.
    - **Without it:** 0.70 m, not hung up.
  - Electron: a screenshot of the screen stance.
  - `npm test` 155/155.
- **Not tested:** with a controller. AI teammates don't set screens yet (that comes with teammate orders).

### 4v: Box-outs (branch `step-4v-box-outs`)
- **Change:** while a shot is up and still high (rising, or above 3.3 m), players near its rim box out.
  - **AI:** within 5.5 m of the rim, they get between their man and the rim, 0.65 m in front of him.
  - **You:** hold B / ○ (keyboard X) within 6 m of the rim.
  - **Pose:** facing the rim, feet wide, low with the hips back, arms out wide with elbows bent; short strong steps (45% speed).
  - **Contact:** a player boxing out holds their ground against an opponent.
  - **After:** when the ball comes down, AI goes for it and jumps as before.
- **Tested:**
  - Electron (`tests/smoke/boxout-check.js`, 2v2): their SG shoots from the top while our Center starts on the wrong side of their Center. He was boxing out and inside his man from the third frame (~0.25 s) to the end, in the box-out pose. The shot went in (0–2).
  - `npm test` 155/155.
- **Not tested:** a missed shot's rebound after a box-out in this check, and boxing out with a controller.

### 4w: A real jump shot (branch `step-4w-jump-shot`)
- **Before:** the shooter stood flat with the ball overhead while the meter filled, and only hopped after letting go.
- **Change:**
  - **The dip:** sink fast (0.2 s), then drive up through the legs.
  - **The rise:** off the floor at 0.36 s, about 0.43 m high (`SHOT_JUMP` in `src/sim/shooting.js`), timed so the top of the jump comes exactly when the meter reaches the middle of the green. A green release is at the top of the jump.
  - **Late release:** letting go late means releasing on the way down. Letting go before the rise is a set shot with a small hop.
  - **Arms:** gather the ball at the chest during the dip, lift it to a set point above the forehead with the shooting elbow under it and the guide hand on the side, then start extending just before the green. The follow-through is unchanged.
  - **Ball:** it now sits in the shooting hand the whole way (it used to follow a fixed path).
- **Tested:**
  - `npm test` 156/156. New test: the top of the jump is at the middle of the green, the jump is 0.3–0.6 m, and take-off is well before the release window.
  - Electron (`tests/smoke/jumpshot-sheet.js`): jump height per frame 0.00 until meter 0.45, then 0.17, 0.29, 0.37, 0.41, released at 0.42 m (top). Graded perfect and went in.
  - Electron: close-ups of the gather (knees bent, ball at the chest), the set point in the air, and the follow-through.
  - Electron: `green-check` 5/5 open and 5/5 guarded.
- **Not tested:** how the new timing feels with a controller (the meter itself is unchanged).

### 4y: Whistle and a walked-out inbound (branch `step-4y-inbounds`)
- **Owner's ask:** no cut to the next team having the ball. A referee's whistle, then the team with the next possession walks to the ball, walks out of bounds at the baseline or sideline depending on what happened, and passes it in.
- **Change:**
  - **Whistle:** `src/sound.js` makes a pea whistle in code (Web Audio: a ~2.9 kHz tone fluttering about 31 times a second, plus breath noise). One short blast for a basket, two for an out, one long one for a shot clock violation or the end of the game.
  - **The sequence (`team.js`, `deadBall` / `stepDead` / `deadInput`):** whistle (everyone pulls up, 0.7 s) -> the nearest player of the team getting the ball walks to it -> carries it in both hands to the inbound spot, just outside the line -> faces in -> passes it in. Their teammates walk to spots a few metres in, one each side. The inbounder's defender stands in front of them with hands up, and the other defenders pick up their men. Everyone walks (about 2.9 m/s). The shot clock doesn't run until the pass.
  - **Where (`src/sim/inbound.js`, unit-tested):** full court basket = the baseline under that hoop, beside the post. Half court basket, a basket that didn't count, or a shot clock violation = the top, just past the half-court line. Out of bounds = the line it crossed, at that spot (away from the corners and the backboard). Full court shot clock violation = the nearest sideline.
  - **You:** if you're nearest, you walk out on your own, then pass (E / A, 1 / 2), or after 4 s it goes to the most open teammate. If a teammate takes it out, press pass to call for it.
  - **Rule change:** on the half court, an out of bounds that changes teams now means take it back past the arc (it used to be a check at the top, which no longer happens). Updated test.
  - Someone who steps out with the ball drops it where they stood.
- **Tested:**
  - `npm test` 161/161 (new `tests/inbound.test.mjs`).
  - Electron (`tests/smoke/inbound-check.js`, 3v3): you dunk -> whistle -> Opponent C walks to the ball (0.7 s) -> carries it out to (-1.6, -7.2), past the baseline (1.0 s) -> sets (1.2 s) -> passes to Opponent LOCK, who caught it. About 3.8 s from the basket to the catch.
  - Electron (same script, 2v2 sideline): their player steps out on the right sideline -> you were nearest, walked to the ball and out to (7.8, 1.1) on the right sideline, defender in front with hands up, teammate getting open.
  - Electron: `out-of-bounds-check` (stepped out: inbound from the right sideline; rolled out: from the baseline), `shot-clock-check` (violation and reset in 2v2), `team-check` 3v3 and 2v2 (baskets inbounded, play goes on, no frames with two holders).
- **Not tested:** how the whistle sounds (smoke runs can't listen), and the inbound with a controller.

### 4z: Score box and possession pop-up (branch `step-4z-score-box`)
- **Owner's ask:** no "their ball" in the middle of the screen after turnovers, outs, misses. A box at the bottom right with both teams' points, and a pop-up on top of it saying whose ball it is.
- **Change:**
  - **Box:** bottom right (team games): YOU (orange) · shot clock · OPP (blue), with a dot under the team that has the ball. The note under it shows the rules, "take it back past the arc", or the winner. The old top-right score and shot clock are gone in team games (Freestyle still shows its points at the top right).
  - **Pop-up:** above the box for 2.8 s, coloured by team: "Your ball" / "Opponent ball", with why: Rebound, Steal, Tipped pass, Blocked shot, Interception, Loose ball, Out of bounds (and who stepped out), Shot clock violation, After the basket / Make it, take it, No basket: not taken back, Taken back: live, Check ball.
  - Removed the "Your ball / Their ball" flashes. Plays (steals, blocks, scores, perfect releases) still flash in the middle.
- **Tested:**
  - Electron (`tests/smoke/score-box-check.js`): screenshot with the pop-up "Out of bounds: you stepped out / Opponent ball" in blue above the box (0 · 12 · 0, dot on OPP, "They have to take it back past the arc").
  - Electron: `out-of-bounds-check` and `shot-clock-check` now read the pop-up; `team-check` 3v3 and 2v2 ran.
- **Not tested:** how it looks at very small window sizes.

### 4za: A marker under you (branch `step-4za-you-ring`)
- **Owner's ask:** a small indicator under your player so you don't lose yourself when players are close together.
- **Change:** in 2v2 and 3v3, a bright yellow ring on the floor under you with a small arrow at the front showing where you face (`youMarker` in `src/main.js`; unlit, drawn over the court lines, hidden in Freestyle).
- **Tested:** Electron screenshot with all six players bunched within about 2 m: the ring is clearly visible under you (#23).
- **Not tested:** the arrow from a camera that sees your front (in the check you faced away from the camera).

## 2026-12-13: Windows installer (branch `step-5a-installer`)
- **Owner's ask:** build the Windows installer promised in the week 5 plan ("Do both").
- **Change:**
  - `package.json` now has an electron-builder config: an NSIS installer for 64-bit Windows (choose the install folder, per user, no admin), built from the local Electron (`electronDist`), packing only the game files (`main.js`, `preload.js`, `app-path.js`, `settings-core.js`, `index.html`, `src/`, `vendor/`, no tests, scripts, web build or reference).
  - **Bug found and fixed:** electron-builder leaves out every `examples` folder in packages, which removed the two Three.js add-ons the game imports (`OrbitControls`, `BufferGeometryUtils`). The installed game showed its menu but the game itself never started. They are now copied in as a file set.
  - The smoke harness works in the installed app too: it saves its screenshot and log next to the settings, because the app can't write inside its own package.
  - electron-builder downloaded its NSIS and 7-Zip build tools into its cache on the first build.
- **Output:** `dist/Moonball-Setup-0.1.0.exe`, 127 MB (gitignored, not uploaded). Not code-signed, so Windows SmartScreen will warn when it runs. The default Electron icon is used.
- **Tested:** the packaged app (`dist/win-unpacked`, data kept in `.userdata/packaged`) ran `team-check`: a 3v3 against AI, 0-2 after 22 s, score box and your ring showing, no page errors.
- **Not tested:** running the installer itself (install, Start menu shortcut, uninstall), hand mode and a controller in the installed app.

## 2026-12-13: Who looks where (branch `step-5b-facing`)
- **Owner's ask:** the defense was forced to look at the rim. Only the offense dribbling the ball should face the rim; offensive players without the ball look at the ball handler (or the ball when it's shot); defenders always look at their man.
- **Change:** a new `lookAt` target (`player.js`), used when a player without the ball is standing still (under 0.6 m/s), set every frame in `team.js`: defense = their man, offense = the ball handler, or the ball when nobody holds it. Face-the-rim when stopped now only applies with the ball (and in Freestyle). Sliding on defense (`faceTarget`) and box-outs are unchanged.
- **Tested:** `npm test` 161/161. Electron (`tests/smoke/look-check.js`, 2v2, AI playing): standing players sampled for 5 s: handler to the rim avg 0° (65 samples), defense to their man avg 0°, worst 1° (129), off-ball offense to the handler avg 0° (65).
- **Not tested:** how it feels with you on defense with a controller.

## 2026-12-13: Feedback round after the final (steps 5c–5f, one branch each)
**Owner's ask:** "The AIs seem to be too good … it seems like they don't miss shots", "on the 2v2 let the game move all the players to a starting position on their own so the controlled player can't move around and get into an advantageous position before the ball is checked up", "The whistle is too loud and doesnt sound like a refereees whistle", and a HUD layout from two reference screenshots: scoreboard bottom right, violations above it, shot feedback at the top, your stats at the top right.

### 5c: AI shooting follows the ratings (branch `step-5c-ai-shooting`)
- **Cause:** the AI's release spread was so tight that open shooters hit the green 70% (rating 77) to 99% (rating 95) of the time, measured over 20,000 simulated releases. In the game, AI jump shots went 5/5 (4 greens).
- **Change:** `aiGreenChance(rating, contest, difficulty)`: open 38% at 80, about 1.1% more per point (12–62%), shrunk by the contest like the green window. `aiReleaseMeter` releases in the green with that chance (allowing for the frame it lets go on), otherwise early or late past it. A **Difficulty** setting (Easy 0.65×, Normal, Hard 1.3×) applies to the other team's jump shots, and to their layups and dunks (0.85× / 1.08×). Your AI teammates play Normal. Shot counters per team (`counts.jumpers`, `greens`, `finishes`, ...).
- **Tested:** `npm test` 165/165 (new `tests/aiShooting.test.mjs`: green rates match the model within 2%, better shooters green more, contest and difficulty lower or raise it, misses land both early and late; settings test for the difficulty). Electron (`tests/smoke/ai-shooting-check.js`, 2 min each, 2v2 and 3v3): AI jump shots 2/5 with 1 green, layups and dunks 10/21. The AI takes few jump shots, so the unit tests are the real measure.

### 5d: 2v2 starting spots (branch `step-5d-check-positions`)
- **Change:** on the half court, during a dead ball everyone, you too, walks to a starting spot on their own (your stick is ignored; pass still calls for the inbound or makes it), and the inbound waits until everyone is within 0.45 m of their spot (at most 4 s). Full court (3v3) is unchanged.
- **Tested:** Electron (`tests/smoke/check-spots-check.js`): their guard steps out while you hold the stick toward the far corner. You walked from (-5, 4) to your receiver spot at (4.9, 3.1) anyway, and the inbound went when everyone was within 0.19–0.44 m of their spot.

### 5e: A real referee's whistle (branch `step-5e-whistle`)
- **Change:** `src/sound.js` now makes a pealess whistle like basketball referees use: three chamber notes (2.65, 2.95, 3.32 kHz) that beat against each other, breath noise, a small pitch jump at the start and a sharp stop. Short blast for a basket, two for an out, a long one for the shot clock or the end. It follows a new **Sound volume** slider (Settings > Gameplay; the setting existed but did nothing).
- **Tested:** Electron (`tests/smoke/whistle-check.js`, rendered offline): at the default volume, loudness -23.4 dBFS (peak -14.9) against the old whistle's -17.4 dBFS (peak -10.2): 6 dB quieter. Strongest frequency 2650 Hz.
- **Not tested:** how it sounds. I can't listen; the owner needs to.

### 5f: HUD layout (branch `step-5f-hud`)
- **Change:** the layout from the owner's reference screenshots, in Moonball's own style (no copied logos or design): shot feedback at the top centre after every shot (whose shot; TIMING Perfect / Good / Early / Late or the layup / dunk make chance; CONTEST; DISTANCE in feet and inches; then the result: Made / Swish +2 or +3 with the assist, Missed, Blocked by …, No basket), your stats at the top right (team games PTS, REB, AST, FG%; Freestyle PTS, FG, FG%), calls above the score box (steals and tips now say who there instead of in the middle). Rebounds count when you pick up a missed shot; assists when your pass is caught less than 5 s before a basket.
- **Tested:** Electron (`tests/smoke/hud-check.js`): an open perfect jump shot showed "Your shot · Perfect · Open 0% · 19'9" · Swish +2", stats 2 PTS 0 REB 0 AST 100 FG%, score 2–0 with "Make it, take it · Your ball" above it. Another run showed "Blocked by Opponent SG".
- **Not tested:** assists and rebounds in a real game, very small windows.
- **Note:** fouls and a 5-second rule don't exist in the game yet, so there are no such calls.

## 2026-12-13: Moon team vs Sun team, court themes and the crowd (steps 6a–6b)
**Owner's ask:** "have your team on the scoreboard say Moon team with a moon logo and the oponent team be Sun team with a sun icon. also add the ability to choose different environments following that theme. let the default be the moon theme but make a jungle theme, tokyo city theme, rooftop theme in miami, etc" (and the earlier idea: the court on the Moon with a crowd).

### 6a: Moon team vs Sun team (branch `step-6a-moon-sun-teams`)
- The score box says MOON and SUN with a crescent moon and a sun drawn in SVG; calls say "Moon ball" / "Sun ball". Your team wears white with moon blue, the Sun team gold with orange. AI opponents are named "Sun PG" etc.
- **Tested:** Electron screenshot of the score box after a basket (MOON 2, SUN 0, "Moon ball").

### 6b: Court themes and the crowd (branch `step-6b-moon-theme`)
- **Themes** (`src/themes.js`, all made in code): **The Moon** (default): grey lunar dust, craters, boulders, a ring of mountains, a black sky full of stars, the Earth (oceans, land, clouds, a blue glow) and a lunar lander. **Downtown** (the original court). **Jungle**: giant trees, bushes, a dusk sky and drifting fireflies. **Tokyo**: tall towers with lit windows, made-up neon signs (no real text or brands), lanterns. **Miami rooftop**: the court on a roof deck with palms in planters, pastel buildings below and the ocean at sunset. Each sets the sky, fog, lights, fence look and stands. Picked in Settings > Gameplay > Court; a theme's scenery is built the first time it's picked.
- **Crowd** (`src/crowd.js`): about 400 astronaut fans (bodies, helmets, visors; three instanced meshes) in four-row stands along both sides and behind the baseline (both baselines on the full court). About two thirds are Moon fans. On a Moon basket, steal or block their fans jump and the Sun fans slump; the other way round for the Sun team. Jumps use the theme's gravity: 1.62 m/s² on the Moon (floaty), Earth gravity elsewhere; the players and the ball keep Earth gravity. Cheers and boos are synthesised in `src/sound.js`.
- **Tested:** `npm test` 166/166 (new: the court setting). Electron (`tests/smoke/theme-check.js`): screenshots of all five themes in 2v2 and the Moon in 3v3 full court, no errors, 250 fps reported at High quality.
- **Not tested:** how the cheers and boos sound; the crowd jump in motion (only stills); performance on a slower PC.

## 2026-12-13: Multiplayer on the same WiFi (step 6d, branch `step-6d-lan`)
**Owner's ask:** "add the ability to play with people on the same wifi in like a multiplayer kind of thing. Have an AI player play as a placeholder for players not used by other users." Choices (asked): games are found automatically on the WiFi (typing an address also works); install `ws` (yes); the firewall prompt explained before building ("Yes, build it").

- **How it works:** the host's PC runs the whole game exactly like a single-player game; people on other PCs each control one player. A guest sends its controls every frame (presses are counted, so each pass, steal or dribble move happens once even if a message is lost or doubled) and draws the game from the host's snapshots (60 a second: every player's position, pose state and stats, and the ball). The score box, calls, shot feedback, whistle and crowd reactions are sent along; good and bad news is flipped for a guest on the Sun team.
- **Network:** the page is sandboxed and can't open sockets, so the Electron main process does it (`net-main.js`): a WebSocket server (`ws` 8.23.2) on TCP 47800 while hosting, and a UDP listener on 47801 that answers "anyone hosting Moonball?". Joiners ask with a broadcast (no listening port of their own, so no firewall prompt when joining). Only private-network addresses (192.168.x.x, 10.x.x.x, 172.16–31.x.x, 169.254.x.x) or this PC can connect; at most 5 guests; messages over 16 KB or not JSON are dropped; names are cleaned to letters, digits and a few marks; everything from a guest is checked and clamped. Nothing goes to the internet.
- **Screens:** main menu > **Multiplayer**: your name, 2v2 / 3v3, Host a game, the list of games found, an address box. **Lobby**: Moon team and Sun team spots by role; click one to play it; empty spots are AI. The host plays for the Moon team and can switch 2v2 / 3v3. After a game everyone goes back to the lobby. If a guest leaves, AI takes over their player; if the host leaves, guests are told and go back.
- **Tested:** `npm test` 171/171 (new `tests/netCodec.test.mjs`: names, presses counted once with a lost and a doubled message, shooting from the held button, bad values clamped, snapshots round-trip). Two copies of the app on this PC (`tests/smoke/lan-host.js` + `lan-guest.js`, hosting on 127.0.0.1): the guest joined, got a Moon seat, the game started on both; the guest ran forward and the host saw its player go from (-4.9, -0.5) to (1.1, -6.4), the same as the guest's screen; when the guest quit, its seat went back to AI. Screens (`lan-screens.js`): the finder listed "Host's 2v2, 127.0.0.1, 3 open seats" found over UDP; the lobby showed the seats. Single-player 2v2 still works (hud-check).
- **Not tested:** two real PCs on a WiFi network and the Windows Firewall prompt (the checks ran on one PC through 127.0.0.1); how smooth it feels over WiFi; a controller on a guest; 3v3 with several guests; the installer with `ws` (not rebuilt).

## 2026-12-13: Multiplayer in the web version, by codes (step 6g, branch `step-6g-web-multiplayer`)
**Owner's ask:** "for the web version make it multiplayer as well"; "is it possible to make the app player play with web players" (yes). Choice (asked): copy-paste codes, no online matchmaking server.

- **How:** a browser can't run a game server or search the network, so web players connect browser-to-browser (WebRTC data channel, `src/rtcLink.js`). To set up the link the two sides swap codes once: the host makes an **invite code** in the lobby, the friend pastes it and gets a **reply code**, the host pastes that back. The codes are the connection offer and answer with their network candidates, compressed (about 650–800 characters, starting "MB1"). No STUN or TURN servers, so nothing goes through the internet and both devices have to be on the same network. The app has codes too (next to its WiFi list), so app and web players can be in one game; the rest (lobby, AI in empty spots, snapshots, input) is the same as step 6d.
- **Tested:** `npm test` 171/171. Electron (`tests/smoke/rtc-check.js`, the dev page and the built `web/` version): the game hosts, a second link in the same window joins by code, gets welcome, lobby and start, takes the Moon spot, and runs forward; the host saw it go from (-4.9, -0.5) to (-4.9, -9.2), the same as its snapshots said; 200 snapshots in about 4 s. Web page (two tabs in a browser at localhost): the Multiplayer screen shows only the code join; the host tab made an invite, the guest tab made a reply, the host connected it, the guest switched to the Sun team, the host started and the guest's page drew the game from the host's start message.
- **Not tested:** playing in the two browser tabs (a background tab stops running, so only the tab in front plays); two real devices; Firefox and Safari (only Chromium: the app and the browser pane); a game across different networks (it won't connect without a STUN server, by design).
- **Note:** if the host switches away from the game window, the game pauses for everyone (the browser stops a page that isn't shown). Same in the app.

## 2026-12-13: A real referee whistle (step 6i, branch `step-6i-whistle-buzz`)
**Owner's ask:** "when the whisle blows, there is a buzzing sound", then "just look online for a basketball ref whistle" and chose a real recording.

- **Cause of the buzz:** the made-in-code whistle had three close notes (2.65, 2.95, 3.32 kHz) beating about 300 times a second. Real pealess whistles beat too ([windytan](https://www.windytan.com/2015/10/pea-whistle-steganography.html)), but much less. First fix: one clean note with an octave (whistle-after.wav); the owner then asked for a real recording.
- **Now:** `src/sounds/referee-whistle.wav` ("Referee whistle blow, gymnasium" by SpliceSound, Freesound 218318, **CC0** public domain, checked on the page; the owner downloaded it). `src/sim/whistleCut.js` finds the blast (0.08–0.55 s) and cuts the game's calls: short 1.42 s (the blast and the gym's echo), double 1.64 s (a chirp and the blast), long 2.04 s (the steady middle held, then the echo). Played at 0.3 x Sound volume: peak -15.3 dBFS at the default volume, about the old whistle's level. The made-in-code whistle stays as a fallback. The crowd's boo uses soft triangle voices instead of sawtooth.
- **Tested:** `npm test` 173/173 (new `tests/whistleCut.test.mjs`: finds the blast, the three calls have the right lengths, end faded out, no clipping). Electron: the calls rendered offline (sent to the owner as whistle-recording.wav); a 2v2 basket blew the whistle with no fallback warning.
- **Not tested:** how it sounds to a person (the owner listens); the boo change by ear.

## 2026-12-13: Crowd murmur (step 6j, branch `step-6j-crowd-murmur`)
**Owner's ask:** "i want a slight crowd sound."
- **Change:** a quiet background murmur of the crowd talking (`crowdMurmur` in `src/sound.js`, made in code): a soft low rumble plus eight chattering "voices" (noise through narrow vowel-like filters that drift, swelling at speaking rhythm), breathing slowly. On while a game is on screen, fading out in menus and Settings; follows Sound volume.
- **Tested:** rendered offline at the default volume: the murmur alone is -41.4 dBFS RMS, about 17 dB under the whistle (sent to the owner as crowd-murmur.wav). A 2v2 with the murmur on ran with no errors. `npm test` 173/173.
- **Then:** the owner heard the made-in-code murmur as "super distorted" and chose a real recording: Freesound 811931 "LUCHA-004" by GAVOSNAYA (CC BY-NC 4.0; 5 min 45 s, 5 channels, 237 MB). Its channel 5 is the announcer's own mic, so the 30 s with the steadiest crowd and that mic quiet (12.5–42.5 s) became `src/sounds/crowd-loop.wav` (mono, 24 kHz, 1.4 MB, end blended into start). In the game it loops at 0.1 x Sound volume: about -44 to -50 dBFS RMS at the default volume, roughly 20 dB under the whistle (rendered as crowd-in-game.wav for the owner). A 2v2 ran with it, no errors.
- **Steady level** (owner: "dont make crowd noise dynamic keep it the same level. i dont want it increasing when a highlight happens"): the cheer and boo sounds on highlights are gone (the fans still jump and slump), and the loop is evened out (loudness measured every 0.1 s and turned toward its average): its swing went from 13.1 dB to 1.9 dB. In the game it plays at 0.05 x Sound volume, -44.7 dBFS RMS at the default volume.
- **Not tested:** how it sounds to a person.

## Credits

- Hand-tracking code is adapted from my earlier project *Air Orchestra* (private repo `IbrahimCart/air-orchestra`; `src/hands.js` and `src/gestures.js`, copies in `reference/`).
- Hand tracking: Google MediaPipe Hand Landmarker (`@mediapipe/tasks-vision` 0.10.14 and `hand_landmarker.task`), Apache License 2.0. See `vendor/mediapipe/NOTICE.md`.
- 3D: Three.js (MIT).

## 2026-12-17: Demo video (branch `step-7a-demo-video`)

- **Prompt:** the course's demo-video assignment (a 1–2 minute video made by a script in `demo/`, with captions, checked with ffprobe, committed as .mp4 and linked from the Artifact 5 card): "do this very quickly".
- **What happened:** `demo/record.cjs` opens the web build in an Electron window, plays a scripted walkthrough through `window.__streetball` (Freestyle, 3v3 on the Moon, a green 2v2 shot with the HUD, the four other courts, the Moon crowd, the Multiplayer screen with an invite code, Settings), pipes every frame to ffmpeg at 30 fps and burns in the captions (`demo/captions.srt`, written from the same script). ffprobe: **106.0 s**, 52.5 MB.
- **Redesign** (owner: "theres no cool design to it though", "you didnt mention the camera controls"): the overlay is drawn in the page over the game: a title intro and closing card over the blurred game, numbered chapter captions, fades between scenes, court name tags, the debug text hidden. A Hand mode chapter drives the player with simulated hand data through the real hand-input path (the same one the webcam uses), with a drawn webcam panel labelled "simulated hand data"; the hand-driven shot went in. ffprobe: **110.0 s**. Frames from every chapter were checked.
- **Not shown:** a real webcam (that would film the owner) and a real two-person game.
- **Music** (owner: "add slight background music"): `demo/music.cjs` makes a quiet lo-fi loop in code (Am-F-C-G pad, bass, soft drums, 84 BPM; no downloaded music), mixed 14 dB down under the video: mean -31.8 dB, peak -17.1 dB. 110.0 s.
- **Transition** (owner: "add a cool transistion as well"): a slanted strip sweeps across between scenes (orange glowing edge, a dark body that covers the screen at the cut, a glowing moon mark in the middle); the old caption hides as it starts. 110.0 s with music.
