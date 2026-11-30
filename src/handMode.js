// Hand mode: webcam + MediaPipe Hand Landmarker -> handInput (gestures -> game input).
// Camera and tracking code adapted from Air Orchestra's src/hands.js, changed to:
//  - load MediaPipe and the model from inside the game (offline; no CDN),
//  - track two hands,
//  - draw a small mirrored preview with both hand skeletons and the left-hand "joystick" circle.
// The camera only starts when the player switches hand mode on, and stops when it's switched off.
// Frames are never recorded or sent anywhere.
import { makeHandInput, assignHands } from './sim/handInput.js';

// Index pairs that draw the hand skeleton (Air Orchestra).
export const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];
const MODEL_URL = new URL('./vendor/mediapipe/hand_landmarker.task', document.baseURI).href;

// Ask for the camera. Throws with a readable message. (Air Orchestra)
async function startCamera(video) {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('This browser cannot use a camera here. Use HTTPS or localhost.');
  }
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
      audio: false,
    });
  } catch (err) {
    if (err.name === 'NotAllowedError') throw new Error('Camera permission was denied. Allow the camera (also in Windows camera privacy settings) and try again.');
    if (err.name === 'NotFoundError' || err.name === 'OverconstrainedError') throw new Error('No camera was found.');
    throw new Error(`Could not open the camera: ${err.message}`);
  }
  video.srcObject = stream;
  await video.play();
  return stream;
}

function stopCamera(video, stream) {
  if (stream) stream.getTracks().forEach((t) => t.stop());
  video.srcObject = null;
}

// Load MediaPipe from the game's own files and create a two-hand tracker. (Air Orchestra, offline)
export async function createTracker() {
  let vision;
  try {
    vision = await import('@mediapipe/tasks-vision');
  } catch (e) {
    throw new Error(`Could not load the hand tracker: ${e.message}`);
  }
  const wasmBase = new URL('./wasm', import.meta.resolve('@mediapipe/tasks-vision')).href;
  const fileset = await vision.FilesetResolver.forVisionTasks(wasmBase);
  const options = (delegate) => ({
    baseOptions: { modelAssetPath: MODEL_URL, delegate },
    runningMode: 'VIDEO',
    numHands: 2,
  });
  let landmarker;
  let delegate = 'GPU';
  try {
    landmarker = await vision.HandLandmarker.createFromOptions(fileset, options('GPU'));
  } catch {
    delegate = 'CPU';
    landmarker = await vision.HandLandmarker.createFromOptions(fileset, options('CPU'));
  }
  return {
    delegate,
    /** @returns array of hands (each 21 landmarks), empty if none */
    detect(source, timeMs) {
      const result = landmarker.detectForVideo(source, timeMs);
      return result.landmarks || [];
    },
    close() {
      landmarker.close();
    },
  };
}

export function makeHandMode({ onStatus = () => {}, onError = () => {} } = {}) {
  const box = document.getElementById('hands');
  const video = box.querySelector('video');
  const overlay = box.querySelector('canvas');
  const statusEl = box.querySelector('.status');
  const ctx = overlay.getContext('2d');
  const input = makeHandInput();

  let tracker = null;
  let stream = null;
  let on = false;
  let starting = false;
  let lastVideoTime = -1;
  let lastDetect = 0;
  let latest = null; // last handInput output (edges are handed out once)
  let hands = [];
  let wantCalib = false;
  const stats = { detections: 0, msTotal: 0 };

  const setStatus = (t) => {
    statusEl.textContent = t;
    onStatus(t);
  };

  function draw() {
    const w = (overlay.width = overlay.clientWidth);
    const h = (overlay.height = overlay.clientHeight);
    ctx.clearRect(0, 0, w, h);
    const X = (p) => (1 - p.x) * w; // mirrored like the video
    const Y = (p) => p.y * h;
    // left-hand joystick: centre and full-speed ring
    const c = input.state.centre;
    const r = 0.11 * w;
    ctx.strokeStyle = 'rgba(120,180,255,0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(c.x * w, c.y * h, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(c.x * w, c.y * h, r * 0.22, 0, Math.PI * 2);
    ctx.stroke();
    const { left } = assignHands(hands);
    for (const lm of hands) {
      const isLeft = lm === left;
      ctx.strokeStyle = isLeft ? '#7fb8ff' : '#ffb35c';
      ctx.lineWidth = 3;
      for (const [a, b] of HAND_CONNECTIONS) {
        ctx.beginPath();
        ctx.moveTo(X(lm[a]), Y(lm[a]));
        ctx.lineTo(X(lm[b]), Y(lm[b]));
        ctx.stroke();
      }
      if (!isLeft && input.state.pinching) {
        ctx.fillStyle = '#7dff9f';
        ctx.beginPath();
        ctx.arc(X(lm[8]), Y(lm[8]), 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  async function enable() {
    if (on || starting) return;
    starting = true;
    box.classList.add('on');
    setStatus('Starting camera...');
    try {
      stream = await startCamera(video);
      setStatus('Loading hand tracker...');
      tracker = tracker || (await createTracker());
      on = true;
      wantCalib = true;
      setStatus('Hold your LEFT hand still in the circle to set its centre');
    } catch (e) {
      stopCamera(video, stream);
      stream = null;
      box.classList.remove('on');
      onError(e.message);
    } finally {
      starting = false;
    }
  }

  function disable() {
    on = false;
    stopCamera(video, stream);
    stream = null;
    hands = [];
    latest = null;
    box.classList.remove('on');
  }

  /** feed hands directly (tests / recorded data), bypassing the camera */
  function feed(handList, dt) {
    hands = handList;
    latest = input.update(handList, dt);
    if (input.calibrating) setStatus('Hold your LEFT hand still... setting centre');
    return latest;
  }

  return {
    get on() {
      return on;
    },
    get starting() {
      return starting;
    },
    toggle() {
      return on ? disable() : enable();
    },
    enable,
    disable,
    recenter() {
      input.calibrate(1.0);
    },
    feed,
    loadTracker: async () => (tracker = tracker || (await createTracker())),
    get tracker() {
      return tracker;
    },
    stats,
    /** call every frame; returns the latest hand input (edges like flick/pass only once) or null */
    tick(nowMs) {
      if (on && tracker && video.readyState >= 2 && video.currentTime !== lastVideoTime) {
        lastVideoTime = video.currentTime;
        const t0 = performance.now();
        hands = tracker.detect(video, nowMs);
        stats.detections++;
        stats.msTotal += performance.now() - t0;
        const dt = lastDetect ? Math.min(0.1, (nowMs - lastDetect) / 1000) : 1 / 30;
        lastDetect = nowMs;
        if (wantCalib && hands.length) {
          input.calibrate(1.0);
          wantCalib = false;
        }
        const wasCalibrating = input.calibrating;
        latest = input.update(hands, dt);
        if (wasCalibrating && !input.calibrating) setStatus('Left hand: move · Right hand: pinch = shoot, swipe = move, fist = pass');
        else if (!hands.length) setStatus('No hands in view');
      }
      if (on || hands.length) draw();
      const out = latest;
      if (latest) latest = { ...latest, flick: null, pass: false }; // edges fire once
      return on || out ? out : null;
    },
  };
}
