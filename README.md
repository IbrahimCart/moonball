# Streetball Moonshot

A 3D half-court streetball game for Windows (2v2, 3v3 and Freestyle), with optional webcam hand-gesture controls.
TCSS 490 Artifact 5 ("The Moonshot").

> Status: **step 3 of 8, plus extras**. A main menu leads to **Freestyle**: one astronaut who moves, dribbles, does six dribble moves, shoots with a timing meter and rebounds, plus a ball machine that passes you the ball. 2v2 and 3v3 are in the menu but greyed out until step 4.

## Main menu

Arrow keys / D-pad / left stick to choose, Enter / Space / A to start. **Esc** or the controller's **Menu** button comes back to it.

## Freestyle controls

| | Keyboard | Xbox controller |
|---|---|---|
| Move | WASD (relative to the camera) | Left stick (partial tilt = slower) |
| Sprint | Shift | RT |
| Shoot | Hold Space, release in the green | Hold X, release in the green |
| Dribble move (by direction) | Arrow keys | Flick the right stick |
| Crossover / behind the back | C / B | LB / RB |
| Ball machine pass (when you don't have the ball) | E | A |
| Camera | V | View button |
| Main menu | Esc | Menu button |

Releasing a shot early falls short; releasing late goes long. Shooting right after a sprint is less accurate. Walk over a loose ball to pick it up. Q (or the button) switches Low/High quality, F toggles fullscreen.

### Dribble moves

The move depends on which way you flick **relative to your player** and **which hand has the ball** (mirrored for the left hand):

| Flick direction | Move | Ends in |
|---|---|---|
| Forward | Hesitation (rise up, then attack) | same hand |
| Toward the other hand | Crossover (Iverson-style) | other hand |
| Toward the ball hand | In-and-out | same hand |
| Back, other-hand side | Behind the back (Crawford-style) | other hand |
| Back, ball-hand side | Spin move | other hand |
| Straight back | Between the legs | other hand |

Keep running (hold a direction) as a move finishes and you get a **speed boost** (up to +35%, fading over about a second).

The **ball machine** stands by the baseline. Press A / E when the ball isn't in your hands: the old ball vanishes and the machine fires a pass that leads you if you're running.

Low quality turns off shadows and renders at 1x pixel ratio. The FPS readout is at the top right.

## Run it (development)

Needs Node.js (LTS) and, for the browser version, Python.

```powershell
npm install
npm start          # desktop window (Electron)
npm run serve      # same game in Chrome at http://localhost:8000/
npm test           # unit tests, no browser needed
```

## Web version

The same game can run on a website. Build a self-contained folder and try it locally:

```powershell
npm run build:web    # copies the game and the Three.js files it uses into web\ (about 2.3 MB)
npm run serve:web    # then open http://localhost:8001/  (only reachable from this PC)
```

To publish, upload the contents of `web\` to a static host (itch.io as an HTML game, Netlify, Cloudflare Pages...). In the browser, settings are kept in the browser's own storage, and keyboard and controller both work. Anyone who can open the page can also read the game's code.

## Planned

- 2v2 and 3v3 with AI teammates you give orders to (step 4), the Moon court and crowd (step 5).
- Hand mode (off by default, toggled with H): hand position steers, pinch to charge, release to shoot (step 6).

## Privacy

The camera is only used after you switch hand mode on. Nothing is recorded or sent anywhere, and the game works fully offline.
