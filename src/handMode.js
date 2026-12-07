// Hand mode: webcam + MediaPipe Hand Landmarker -> handInput (gestures -> game input).
// Camera and tracking code adapted from Air Orchestra's src/hands.js, changed to:
//  - load MediaPipe and the model from inside the game (offline; no CDN),
//  - track two hands, let the player pick which camera, and say clearly what the camera is doing
//    (no picture / black picture / no hands / which hands are tracked),
//  - draw a small preview with both hand skeletons and the left-hand "joystick" circle.
// The camera only starts when the player switches hand mode on, and stops when it's switched off.
// Frames are never recorded or sent anywhere.
import { makeHandInput, assignHands } from './sim/handInput.js';
import { pickCamera } from './sim/cameraPick.js';

const OPEN_TIMEOUT_MS = 8000;
/**
 * getUserMedia with a time limit: some devices (e.g. a capture card with no signal) can stall when
 * opened. If it answers after we gave up, that late stream is stopped at once.
 */
function openWithTimeout(constraints) {
  return new Promise((resolve, reject) => {
    let done = false;
    const timer = setTimeout(() => {
      done = true;
      const e = new Error('timeout');
      e.name = 'TimeoutError';
      reject(e);
    }, OPEN_TIMEOUT_MS);
    navigator.mediaDevices.getUserMedia(constraints).then(
      (s) => {
        if (done) s.getTracks().forEach((t) => t.stop());
        else {
          clearTimeout(timer);
          resolve(s);
        }
      },
      (err) => {
        if (!done) {
          clearTimeout(timer);
          reject(err);
        }
      }
    );
  });
}

// Index pairs that draw the hand skeleton (Air Orchestra).
export const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];
const MODEL_URL = new URL('./vendor/mediapipe/hand_landmarker.task', document.baseURI).href;

/**
 * List the cameras: { cameras: [{deviceId, label}], hidden }.
 * Browsers hide the real list (one nameless entry, no ID) until a camera has been opened once on
 * this page. With `unlock: true` (only when the player presses "Find my cameras") the camera is
 * switched on for a moment to unlock the list, then straight off again. Nothing is recorded.
 */
export async function listCameras({ unlock = false } = {}) {
  if (!navigator.mediaDevices?.enumerateDevices) return { cameras: [], hidden: false };
  const read = async () => (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
  let devices = await read();
  let hidden = devices.length === 0 || devices.some((d) => !d.deviceId || !d.label);
  if (hidden && unlock && navigator.mediaDevices.getUserMedia) {
    try {
      const s = await openWithTimeout({ video: true, audio: false });
      s.getTracks().forEach((t) => t.stop());
    } catch {
      // permission refused / no camera: the list stays hidden
    }
    devices = await read();
    hidden = devices.length === 0 || devices.some((d) => !d.deviceId || !d.label);
  }
  const cameras = devices.filter((d) => d.deviceId).map((d, i) => ({ deviceId: d.deviceId, label: d.label || `Camera ${i + 1}` }));
  return { cameras, hidden };
}

// Ask for the camera. Throws with a readable message. (Air Orchestra, plus picking a device:
// the one chosen in Settings, else "Automatic" = the first real webcam, not a capture card or a
// virtual camera; see sim/cameraPick.js)
async function startCamera(video, chosenId) {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('This browser cannot use a camera here. Use HTTPS or localhost.');
  }
  const { cameras, hidden } = await listCameras().catch(() => ({ cameras: [], hidden: true }));
  const deviceId = pickCamera(cameras, chosenId);
  // Ask for the full 16:9 picture: a 4:3 request (640x480) makes most webcams crop the sides off.
  const size = { width: { ideal: 1280 }, height: { ideal: 720 }, aspectRatio: { ideal: 16 / 9 } };
  const want = deviceId ? { ...size, deviceId: { exact: deviceId } } : { ...size, facingMode: 'user' };
  let stream;
  try {
    stream = await openWithTimeout({ video: want, audio: false });
  } catch (err) {
    // the chosen camera is gone (unplugged)? fall back to the default one
    if (deviceId && (err.name === 'OverconstrainedError' || err.name === 'NotFoundError')) return startCamera(video, '');
    if (err.name === 'TimeoutError') throw new Error('The camera did not respond. If it is a capture card or virtual camera, pick your webcam in Settings > Hand camera.');
    if (err.name === 'NotAllowedError') throw new Error('Camera permission was denied. Allow the camera (also in Windows camera privacy settings) and try again.');
    if (err.name === 'NotFoundError' || err.name === 'OverconstrainedError') throw new Error('No camera was found. Is a webcam connected?');
    if (err.name === 'NotReadableError') throw new Error('The camera is busy. Close other apps using it (Zoom, Teams, Discord, Camera) and try again.');
    throw new Error(`Could not open the camera: ${err.message}`);
  }
  // In a browser the camera list is hidden until the camera is allowed, so the first open had to
  // take the browser's default (which may be a capture card or virtual camera). Now that the list
  // is visible, switch to the right camera if the default wasn't it.
  if (hidden) {
    const after = await listCameras().catch(() => ({ cameras: [] }));
    const best = pickCamera(after.cameras, chosenId);
    const current = stream.getVideoTracks()[0]?.getSettings?.().deviceId;
    if (best && best !== current) {
      try {
        const better = await openWithTimeout({ video: { ...size, deviceId: { exact: best } }, audio: false });
        stream.getTracks().forEach((t) => t.stop());
        stream = better;
      } catch {
        // keep the camera we already have
      }
    }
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

/**
 * @param opts.getSettings () => settings.hands (deviceId, mirror, preview, stickRadius, swipeSpeed, pinchOn)
 */
export function makeHandMode({ onError = () => {}, getSettings = () => ({}) } = {}) {
  const box = document.getElementById('hands');
  const video = box.querySelector('video');
  const overlay = box.querySelector('canvas');
  const statusEl = box.querySelector('.status');
  const ctx = overlay.getContext('2d');
  const input = makeHandInput();
  const probe = document.createElement('canvas'); // tiny copy of the picture to check brightness
  probe.width = 32;
  probe.height = 24;
  const probeCtx = probe.getContext('2d', { willReadFrequently: true });

  let tracker = null;
  let stream = null;
  let on = false;
  let starting = false;
  let cameraLabel = '';
  let startedAt = 0;
  let lastVideoTime = -1;
  let lastDetect = 0;
  let lastProbe = 0;
  let brightness = -1; // 0..255 average of the picture, -1 = not measured yet
  let darkSince = 0;
  let latest = null; // last handInput output (edges are handed out once)
  let hands = [];
  let wantCalib = false;
  const stats = { detections: 0, msTotal: 0 };
  /** state for the status line: 'off' | 'starting' | 'waiting' | 'black' | 'nohands' | 'calibrating' | 'tracking' */
  let state = 'off';

  const setStatus = (kind, text) => {
    state = kind;
    statusEl.textContent = text;
    statusEl.dataset.kind = kind; // colours the dot: red / amber / green
  };

  function applyLook() {
    const s = getSettings();
    box.classList.toggle('mirror', s.mirror !== false);
    box.classList.toggle('nopreview', s.preview === false);
    input.setConfig({
      stickRadius: s.stickRadius ?? 0.11,
      swipeSpeed: s.swipeSpeed ?? 1.4,
      pinchOn: s.pinchOn ?? 0.28,
    });
  }

  function measureBrightness(nowMs) {
    if (nowMs - lastProbe < 400 || video.readyState < 2) return;
    lastProbe = nowMs;
    try {
      probeCtx.drawImage(video, 0, 0, probe.width, probe.height);
      const d = probeCtx.getImageData(0, 0, probe.width, probe.height).data;
      let sum = 0;
      for (let i = 0; i < d.length; i += 4) sum += d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
      brightness = sum / (d.length / 4);
      if (brightness < 10) darkSince = darkSince || nowMs;
      else darkSince = 0;
    } catch {
      brightness = -1;
    }
  }

  function draw() {
    const w = (overlay.width = overlay.clientWidth);
    const h = (overlay.height = overlay.clientHeight);
    ctx.clearRect(0, 0, w, h);
    if (!w || !h) return;
    const mirror = getSettings().mirror !== false;
    const X = (p) => (mirror ? 1 - p.x : p.x) * w; // matches the video
    const Y = (p) => p.y * h;
    // left-hand joystick: centre and full-speed ring (the centre is stored in mirrored coords)
    const c = input.state.centre;
    const cx = (mirror ? c.x : 1 - c.x) * w;
    const r = input.config.stickRadius * w;
    ctx.strokeStyle = 'rgba(120,180,255,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, c.y * h, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, c.y * h, r * 0.22, 0, Math.PI * 2);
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

  function updateStatus(nowMs) {
    const cam = cameraLabel ? `"${cameraLabel}"` : 'the camera';
    if (video.readyState < 2) {
      if (nowMs - startedAt > 3000) setStatus('black', `No picture from ${cam}. Another app may be using it, or pick another camera in Settings > Hand camera.`);
      else setStatus('waiting', `Waiting for a picture from ${cam}...`);
      return;
    }
    if (darkSince && nowMs - darkSince > 1500) {
      setStatus('black', `The picture from ${cam} is black. Is the lens covered or a privacy switch on? If it's a virtual camera (OBS, Snap...), pick your real webcam in Settings > Hand camera.`);
      return;
    }
    if (brightness < 0 || darkSince) {
      setStatus('waiting', `Checking the picture from ${cam}...`);
      return;
    }
    if (input.calibrating) {
      setStatus('calibrating', 'Hold your LEFT hand still... setting the centre of the blue circle');
      return;
    }
    const { left, right } = assignHands(hands);
    if (!left && !right) {
      setStatus('nohands', `Camera OK (${cameraLabel || 'webcam'}). Show both hands, palms to the camera.`);
      return;
    }
    const mark = (ok) => (ok ? 'yes' : 'no');
    setStatus('tracking', `Tracking: left hand ${mark(left)}, right hand ${mark(right)}${input.state.pinching ? ' (pinch)' : ''}`);
  }

  async function enable() {
    if (on || starting) return;
    starting = true;
    applyLook();
    box.classList.add('on');
    setStatus('starting', 'Starting the camera...');
    try {
      stream = await startCamera(video, getSettings().deviceId || '');
      cameraLabel = stream.getVideoTracks()[0]?.label || '';
      startedAt = performance.now();
      darkSince = 0;
      brightness = -1;
      setStatus('starting', `Camera "${cameraLabel || 'webcam'}" is on. Loading the hand tracker...`);
      tracker = tracker || (await createTracker());
      on = true;
      wantCalib = true;
    } catch (e) {
      stopCamera(video, stream);
      stream = null;
      box.classList.remove('on');
      setStatus('off', 'Hand mode is off');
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
    cameraLabel = '';
    box.classList.remove('on');
    setStatus('off', 'Hand mode is off');
  }

  /** feed hands directly (tests / recorded data), bypassing the camera */
  function feed(handList, dt) {
    hands = handList;
    latest = input.update(handList, dt);
    return latest;
  }

  return {
    get on() {
      return on;
    },
    get starting() {
      return starting;
    },
    get state() {
      return state;
    },
    get cameraLabel() {
      return cameraLabel;
    },
    get brightness() {
      return brightness;
    },
    toggle() {
      return on ? disable() : enable();
    },
    enable,
    disable,
    /** restart the camera (after picking a different one in Settings) */
    async restart() {
      if (!on) return;
      disable();
      await enable();
    },
    recenter() {
      input.calibrate(1.0);
    },
    applySettings: applyLook,
    feed,
    loadTracker: async () => (tracker = tracker || (await createTracker())),
    get tracker() {
      return tracker;
    },
    stats,
    /** call every frame; returns the latest hand input (edges like flick/pass only once) or null */
    tick(nowMs) {
      if (on) {
        measureBrightness(nowMs);
        if (tracker && video.readyState >= 2 && video.currentTime !== lastVideoTime) {
          lastVideoTime = video.currentTime;
          const t0 = performance.now();
          hands = tracker.detect(video, nowMs);
          stats.detections++;
          stats.msTotal += performance.now() - t0;
          const dt = lastDetect ? Math.min(0.1, (nowMs - lastDetect) / 1000) : 1 / 30;
          lastDetect = nowMs;
          if (wantCalib && assignHands(hands).left) {
            input.calibrate(1.0);
            wantCalib = false;
          }
          latest = input.update(hands, dt);
        }
        updateStatus(nowMs);
      }
      if (on || hands.length) draw();
      const out = latest;
      if (latest) latest = { ...latest, flick: null, pass: false }; // edges fire once
      return on || out ? out : null;
    },
  };
}
