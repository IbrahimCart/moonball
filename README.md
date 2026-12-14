# Moonball

A 3D half-court streetball game for Windows (2v2, 3v3 and Freestyle), with optional webcam hand-gesture controls.
TCSS 490 Artifact 5 ("The Moonshot").

> Status: **step 4 of 8**. A main menu leads to three modes:
> - **Freestyle:** one astronaut who moves, dribbles, does six dribble moves, shoots with a timing meter, lays it in or dunks, and rebounds, plus a ball machine that passes you the ball.
> - **2v2:** half court, make it, take it, to 21.
> - **3v3:** full court, to 21.
>
> In 2v2 and 3v3 you pick your player (each role has its own ratings), and AI plays your teammates and the other team. Teammate orders are still to come.

## Team games (2v2 / 3v3)

After choosing 2v2 or 3v3, **pick your player**. Both teams have the same lineup, your AI teammates take the other roles, and you guard the same role on the other team.

| Mode | Player 1 | Player 2 | Player 3 |
|---|---|---|---|
| 3v3 | Point Guard: elite shooter, playmaker and ball handler; average finisher and defender | Lockdown Defender: best defender, steady three (78), decent dunker, poor playmaker | Center: best rebounder and finisher, shoots like the lockdown, good defender, slowest on the team |
| 2v2 | Shooting Guard: taller, very high mid-range, consistent three, good defender, decent finisher | Center (same as 3v3) | – |

Ratings change the game: your shooting rating for the shot you're taking sets the size of the green window. Speed sets how fast you run. Defense makes steals, blocks and contests stronger, and ball handling makes you harder to strip. Playmaking makes your passes harder to tip. Rebounding makes you jump higher. Finishing and dunk decide layups and dunks.

Your teammates (white and orange) and the other team (navy and blue) are AI. They spread out, drive, pass, shoot, finish at the rim, defend, steal and rebound.

- **3v3: full court**, to 21. Your team attacks the near hoop, the other team the far one. After a basket, the team that was scored on inbounds it from the baseline under that hoop and brings it up. Nobody has to take it back. Shot clock: 24 s.
- **2v2: half court**, make it, take it, to 21. The team that scores keeps the ball. After a steal or defensive rebound, take the ball back past the 3-point line before scoring, or the basket doesn't count. Shot clock: 12 s; when it runs out, the other team gets it at the top. After a basket the scoring team inbounds it from the top.
- **Both:** baskets count 2 or 3.
- **Out of bounds:** past the sidelines or a baseline (on the half court also the half-court line), or off the fence. The team that touched the ball last loses it, and the other team inbounds it from the line where it went out. On the half court, if that changed teams, take it back past the arc.
- **Dead balls and inbounds:** after a basket, an out of bounds or a shot clock violation the referee's whistle blows. The nearest player of the team getting the ball walks to it, carries it out of bounds and passes it in while their teammates get open and the defense picks up. If that's you, you walk out on your own; then pass (E / A, or 1 / 2) or it goes to the most open teammate after 4 s. If a teammate takes it out, press pass to call for the inbound.
- **The screen:** your stats at the top right (PTS, REB, AST, FG%; Freestyle: points and makes). After every shot, the top shows whose shot it was, TIMING (Perfect / Good / Early / Late, or the layup / dunk make chance), CONTEST and DISTANCE, then the result (Made, Swish, Missed, Blocked). The score box is at the bottom right: your points, the shot clock and theirs, with a dot on the team that has the ball. Calls pop up above it: whose ball it is and why (rebound, steal, out of bounds, shot clock, after the basket...).
- **Moon team vs Sun team:** your team is the Moon team (white and blue suits, a moon on the score box), the other team the Sun team (gold and orange, a sun).
- **Multiplayer with codes** (web version and app): the host clicks **Invite a player with a code** in the lobby and sends the code to a friend (text, chat...). The friend pastes it under **Join with a code**, clicks **Make reply code** and sends that back; the host pastes it and clicks **Connect**. One invite per friend. App and web players can play in the same game. It connects the two devices directly (no server), so they have to be on the same network.
- **Multiplayer on the same WiFi** (main menu > Multiplayer, Windows app only): type your name, pick 2v2 or 3v3 and **Host a game**, or join a game from the list (games on your WiFi show up on their own) or by typing the host's address. In the lobby everyone clicks the spot they want to play; the host plays for the Moon team, guests can join either team, and **AI plays every empty spot** (and takes over if someone leaves). The host starts the game. The first time you host, **Windows Firewall asks** whether Moonball may use the network: allow it on **private networks** only. Hosting opens TCP port 47800 and UDP port 47801 while you host, only to PCs on your own network.
- **Courts** (Settings > Gameplay > Court): The Moon (default: craters, the Earth in a black starry sky, a lunar lander), Downtown (the original dusk city), Jungle (giant trees, fireflies), Tokyo (towers and neon signs) and a Miami rooftop at sunset. An astronaut crowd in stands surrounds the court: the Moon team's fans cheer and jump when you score, steal or block, the Sun fans sag and boo when the Sun team does. On the Moon the crowd floats when it jumps (low gravity is only for the crowd).
- **Difficulty** (Settings > Gameplay: Easy, Normal, Hard): how well the other team shoots and finishes. On Normal the AI hits the green about as often as a decent player with the same rating (a 92 three-point shooter about half the time when open, much less when contested).
- **Half court dead balls:** everyone, you too, walks to a starting spot on their own and the inbound waits until they are there, so nobody gets a head start.
- **Shooting and contests:** a release in the green always goes in. Defenders shrink your green window by distance, by hands up or down (hands down is weaker but still counts), by facing you, and by their defense rating. The contest % shows at the top after every shot.
- **Layups and dunks:** press shoot within about 2.6 m of the rim. With a dunk rating of 70+ and a run at the rim you dunk; otherwise it's a layup. There's no meter: your finishing or dunk rating against the contest decides it, and the banner shows the make chance.
- **Rebounds:** standing, you only grab a loose ball about waist high. Jump (Y / △ / Z) for one coming down overhead.
- **Passes:** a pass steers to its receiver and only the receiver can catch it, but a defender within reach can tip it.
- **Pause:** Esc pauses. **Resume** (or Esc again) goes back to the same game.

| Action | Keyboard | Controller |
|---|---|---|
| Pass (to the teammate you face or push toward) / call for the ball | E | A |
| Pass to / call Teammate 1, Teammate 2 | 1, 2 | – |
| Steal (on the ball handler or a pass going by) / block (right after a shot) | X, or Space without the ball | B, or X (□) without the ball |
| Hands up on defense (hold, without the ball) | hold ↑ | hold right stick up |
| Jump for a rebound / block (without the ball) | Z | Y (△) |
| Set a screen (hold, while a teammate has the ball) / box out (hold, while a shot is up) | hold X | hold B (○) |

Steals are easier when the ball handler's move swings the ball out in front of you. A missed reach takes a moment before you can try again. Without the ball, the shoot button (X / □ / Space) also steals.

**Screens and box-outs:** a defender who runs into your screen gets hung up for a moment, and an AI ball handler comes off it. When a shot goes up, players near the rim box out (low, arms wide, between their man and the rim) before going for the ball.

**Rebounds:** standing, you only grab a loose ball about waist high. For a ball coming down overhead, jump (Y / △ / Z): your arms go up and you reach about 2.9 m. AI players jump for rebounds too.

Moving, sprinting, shooting and dribble moves work as in Freestyle. In hand mode, a fist passes.

## Main menu

Arrow keys / D-pad / left stick to choose, Enter / Space / A to start. **Esc** or the controller's **Menu** button comes back to it.

## Settings

Main menu > **Settings** (Esc or the controller's Menu button during play takes you to the menu). Everything saves automatically and applies straight away:

- **Keyboard:** rebind every key. Click a key, press the new one (Backspace clears it, Esc cancels). A key can only do one thing.
- **Controller:** rebind every button (sticks stay: left = move, right flick = moves), stick dead zone, vibration.
- **Hand camera:** choose which webcam, mirror the preview, show/hide the preview, re-centre, and sensitivity (movement distance, swipe speed, pinch, shot timing compensation).
- **Graphics:** quality, resolution, FPS counter, fullscreen.
- **Game camera:** starting view, field of view, follow-camera distance and height.
- **Gameplay:** face the rim when you stop, show the shot meter, show the controls line.

Each tab has **Reset this tab**. The defaults are below.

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

## Hand mode (webcam gestures)

Press **H** or the **Hands** button (top right) to switch it on; the camera starts only then, and stops when you switch it off. A small mirrored preview shows your hands. Nothing is recorded or sent anywhere; the hand tracker (Google's MediaPipe) runs on this computer.

The line under the preview says what's happening, with a coloured dot: **green** = tracking your hands, **amber** = starting / checking / no hands in view, **red** = a problem. If it says the picture is **black**, the lens may be covered, a privacy switch may be on, another app may be using the camera, or Windows picked a virtual camera (OBS, Snap...): choose your real webcam in **Settings > Hand camera**.

- **Left hand = joystick.** When hand mode starts, hold your left hand still for a second; that spot becomes the centre (the blue circle). Move your hand away from it to run that way (up = toward the hoop); push it far out to sprint. **G** re-centres.
- **Right hand = actions.** **Pinch** (thumb and index finger) and hold to charge the shot, **open** to release. **Swipe** quickly in a direction for a dribble move (same directions as the right stick). **Make a fist** for a ball-machine pass.
- Keyboard and controller keep working at the same time. Good light and a plain background help.

## Play it online

**https://ibrahimcart.github.io/moonball/** (keyboard or controller; hand mode asks for camera permission in the browser).

## Web version

The same game can run on a website. Build a self-contained folder and try it locally:

```powershell
npm run build:web    # copies the game, Three.js and the hand tracker into web\ (about 20 MB)
npm run serve:web    # then open http://localhost:8001/  (only reachable from this PC)
```

`npm run publish:web -- --yes` rebuilds it and pushes it to the `gh-pages` branch, which GitHub Pages serves at the address above (without `--yes` it only says what it would do). In the browser, settings are kept in the browser's own storage, and keyboard and controller both work.

## Planned

- Teammate orders with speech bubbles for 2v2/3v3 (rest of step 4), the Moon court and crowd (step 5).
- Hand mode in 2v2/3v3, including finger counts (1 or 2) to give teammate orders.

## Privacy

The camera is only used after you switch hand mode on. Nothing is recorded or sent anywhere, and the game works fully offline.

## Credits

- Crowd sound: 30 s from "LUCHA-004" by GAVOSNAYA, https://freesound.org/s/811931/ (CC BY-NC 4.0: credit the author, no commercial use). A lucha libre crowd at Arena Coliseo, Mexico City, cut where the announcer is quiet. Because of this license Moonball must not be sold while this sound is in it.

- Referee whistle: "Referee whistle blow, gymnasium" by SpliceSound, https://freesound.org/s/218318/ (CC0 1.0, public domain). Cut into the game's calls in `src/sim/whistleCut.js`.
