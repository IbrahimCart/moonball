# Moonball (The Moonshot): handover for this PC

Written 2026-12-06 after setting the project up on the new PC. TCSS 490 Artifact 5.

## Where it lives and what state it's in

- **Folder:** `C:\Users\ibrah\code\moonball` (the old PC used `D:\streetball`).
- **Branch:** `step-3j-coming-soon`, which is in sync with GitHub. This branch has all the work. **`main` is stale** (step 2 only), so don't start from it.
- **Repo:** https://github.com/IbrahimCart/moonball (public). Live web build: https://ibrahimcart.github.io/moonball/ (from the `gh-pages` branch, built from `step-3j-coming-soon @ fb6a738`).
- **Checked on this PC:**
  - `npm install` works, and `npm test` passes 99/99.
  - The Electron smoke run loads the main menu at 75 fps.
  - Git commits use your usual name and email (set for this repo).
- **Not checked on this PC:**
  - the Xbox controller
  - webcam hand mode
  - `npm run serve` / `npm run build:web`
  - `npm run dist` (it has never been run anywhere)
- **Installed:** Node 26.14 LTS / npm 11, Python 3.12 (`py` works), Git, GitHub CLI (signed in as IbrahimCart), Claude Code.
- **Not carried over from the old PC:** `.userdata/` (your saved key bindings, camera choice and quality, now back to defaults), `.publish/` (recreated automatically on the next publish), and anything that was never pushed. If you worked on step 4 on the old PC after Nov 29, it's only there.

## Daily commands (run in the project folder)

```powershell
Set-Location C:\Users\ibrah\code\moonball
```
```powershell
npm start
```
```powershell
npm test
```
```powershell
npm run serve
```

- `npm start` opens the game in Electron.
- `npm test` runs the unit tests (99).
- `npm run serve` serves the browser version at http://localhost:8000/.

Smoke check, which saves `smoke.png` and quits:
```powershell
$env:STREETBALL_SMOKE=1; npm start; Remove-Item Env:STREETBALL_SMOKE
```

A scripted gameplay check. Replace `freestyle-check` with any file in `tests\smoke\`:
```powershell
$env:STREETBALL_SMOKE=1; $env:STREETBALL_SMOKE_JS = Get-Content tests\smoke\freestyle-check.js -Raw; npm start; Remove-Item Env:STREETBALL_SMOKE, Env:STREETBALL_SMOKE_JS
```

## How the work is organised (keep doing it this way)

- **One branch per change**, each started from the previous step's branch: `step-2-court-look` → `step-3-player-ball` → … → `step-3j-coming-soon`. Start the next one like this:
  ```powershell
  git switch -c step-4-teams
  ```
- Merge into `main` only after you've tested it. To catch `main` up once you're happy with 3j:
  ```powershell
  git switch main; git merge --ff-only step-3j-coming-soon; git push; git switch step-3j-coming-soon
  ```
- **LOG.md is graded.** Add an entry for every session: the prompt, what happened, what was tested, and what was **not tested**. Write in the same honest voice as the existing entries.
- No "Co-Authored-By Claude" / "Generated with Claude Code" lines in commits.
- The repo is public, so never commit secrets. `npm run publish:web -- --yes` puts the current branch on the public site, even with uncommitted changes.

## Code map

| Area | Files |
|---|---|
| Electron shell, security | `main.js` (custom `app://game/` scheme, sandbox, camera-only permission), `preload.js`, `app-path.js` |
| Page / import map | `index.html`. **If you edit the import map, recompute its SHA-256 and update the CSP hash**, or the page silently won't load. |
| Game loop, scene | `src/main.js`, `src/environment.js`, `src/textures.js` (all textures are made in code), `src/courtDims.js` |
| Player, ball, camera | `src/player.js`, `src/astronaut.js`, `src/animator.js`, `src/camera.js` |
| Menu, HUD, settings UI | `src/menu.js`, `src/hud.js`, `src/settingsUI.js`, `src/settings.js` |
| Input | `src/input.js`, `src/sim/gamepad.js`, `src/handMode.js` (camera + MediaPipe) |
| **Pure logic, unit-tested** | `src/sim/*.js`: `ballPhysics`, `shooting`, `moves` (`classifyFlick`), `pass`, `gait`, `cameraPick`, `handGestures`, `handInput`, `settingsCore` (the one source of truth for settings) |
| Tests | `tests/*.test.mjs` (node --test), `tests/smoke/*.js` (drive `window.__streetball.input`) |
| Web build | `scripts/build-web.mjs` → `web/`, `scripts/publish-web.mjs` → `gh-pages` |

Rule of thumb: new game logic goes in `src/sim/` with no DOM or Three.js, and gets a test in `tests/`.

## What's left

Steps 1–3 (plus 3b–3j) are done. Remaining, from `CLAUDE.md`, `README.md` and the portfolio card:

1. **Step 4: 2v2 / 3v3.** This is the big one.
   - AI teammates and opponents.
   - You're locked to one player.
   - A team-pick menu with a roster of distinct astronauts.
   - Steal/block key. A and B on the controller are kept free for pass and steal.
   - Teammate orders, per the approved layout in `CLAUDE.md`: 1/2 = pass / ask for the ball / double-team; R+1/2 = screen / teammate shoots; T+1/2 = cut / drive / switch. Each order shows a speech bubble over the teammate. Teammates also play on their own.
   - The 2v2/3v3 menu items currently say "Coming soon" (`src/menu.js`).
2. **Step 5: the Moon.**
   - Lunar court with craters, a starry sky and Earth.
   - An astronaut crowd that cheers or boos on game events, using low gravity for the crowd only.
   - Net animation. The net is already line geometry for this.
3. **Step 6: offline MediaPipe.** Mostly done already: the `.task` model and the library are local. Confirm the wasm files get packaged.
4. **Hand mode in 2v2/3v3**, including finger counts (1 or 2) for teammate orders. Planned in the README.
5. **Step 8: Windows installer** (`npm run dist`). Before the first run:
   - Exclude `web/`, `scripts/` and `tests/` from the electron-builder package.
   - Check whether the unapproved `electron-winstaller` install script matters.
   - `npm audit` shows moderate warnings inside electron-builder's toolchain (LOG, Nov 29).

(The repo doesn't spell out step 7. Check the original "Streetball Moonshot: PC build brief" you pasted on Nov 26.)

### Deadlines

- **Dec 7:** live class demo.
- **Dec 13:** Windows installer, the portfolio card, LOG.md and your reflection are all due.

Portfolio card to update: `C:\Users\ibrah\code\IbrahimCart.github.io\projects.js`. Fill in the Moonshot card's week 4 and week 5 `result` fields, and set the artifact to released.

For Dec 13, the realistic order is: the installer first (it's required), then the card, log and reflection, then as much of step 4 as time allows. Steps 4 and 5 are large.

## Things that will trip you up on this PC

- `CLAUDE.md` now points at `C:\Users\ibrah\code\moonball` and `C:\Users\ibrah\code\air-orchestra` (updated 2026-12-06), so Claude Code will work in this folder.
- **Camera:** Windows Settings → Privacy & security → Camera → allow desktop apps. "Automatic" skips capture cards and virtual cameras (Elgato, OBS), so pick the real webcam in Settings → Hand camera.
- **Line endings:** `.gitattributes` forces LF. Don't let an editor "fix" them.
- Internal names still say `streetball` (`STREETBALL_*` env vars, `window.__streetball`, the settings storage key). That's intentional; don't rename them.
- `.claude/launch.json` (`streetball-web`, port 8000) works as is for previewing in the Claude app.
