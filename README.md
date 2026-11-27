# Streetball Moonshot

A 3D 1v1 half-court streetball game for Windows, with optional webcam hand-gesture controls.
TCSS 490 Artifact 5 ("The Moonshot").

> Status: **step 2 of 8**. The dusk court, hoop, fence, floodlights and city are built, and you can look around. There is no player or gameplay yet.

## Current controls (step 2)

- Drag with the mouse to look around, and use the scroll wheel to zoom.
- **C**: next camera view · **Q** or the button: Low/High quality · **F**: fullscreen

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
