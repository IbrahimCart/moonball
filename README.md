# Streetball Moonshot

A 3D 1v1 half-court streetball game for Windows, with optional webcam hand-gesture controls.
TCSS 490 Artifact 5 ("The Moonshot").

> Status: **step 3 of 8**. You control one astronaut: move, dribble, shoot with a timing meter, rebound, and score 2s and 3s. No defender or teams yet.

## Current controls (step 3)

- **WASD**: move (relative to the camera) · **Shift**: sprint
- **Hold Space** to rise into your shot, and **release when the meter is in the green**. Releasing early falls short, releasing late goes long. Shooting right after a sprint is less accurate.
- **C**: crossover · **B**: behind the back. Both switch the ball to your other hand with a quick burst to that side.
- Walk over a loose ball to pick it up.
- **V**: camera (Follow, then 4 fixed views you can drag around) · **Q** or the button: Low/High quality · **F**: fullscreen

### Xbox controller

Plug it in (USB or Bluetooth) and press any button. The game shows "Controller connected" and the help line switches to controller buttons. Keyboard and controller both work at the same time.

- **Left stick**: move (partial tilt = slower) · **RT**: sprint
- **Hold X** to shoot, release in the green
- **LB** or flick the **right stick** left/right: crossover · **RB** or flick the right stick down: behind the back
- **View** button: camera
- A short rumble when you score

Low quality turns off shadows and renders at 1x pixel ratio. The FPS readout is at the top right.

## Run it (development)

Needs Node.js (LTS) and, for the browser version, Python.

```powershell
npm install
npm start          # desktop window (Electron)
npm run serve      # same game in Chrome at http://localhost:8000/
npm test           # unit tests, no browser needed
```

## Planned controls

- Keyboard: WASD to move, Shift to sprint, hold Space to charge a shot and release to shoot.
- Hand mode (off by default, toggled with H): hand position steers, pinch to charge, release to shoot.

## Privacy

The camera is only used after you switch hand mode on. Nothing is recorded or sent anywhere, and the game works fully offline.
