// Camera and MediaPipe Hand Landmarker (hand tracking runs in the browser).
// MediaPipe is the tracker; it is not a model we trained.
// The library and the model file are loaded from public CDNs the first time the camera starts.

const MP_VERSION = "0.10.14";
const MP_BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}`;
const MODEL_URL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

// Index pairs that draw the hand skeleton.
export const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];

// Ask for the camera. Must be called from a click. Throws with a readable message.
export async function startCamera(video) {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("This browser cannot use a camera here. Use HTTPS or localhost.");
  }
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
      audio: false,
    });
  } catch (err) {
    if (err.name === "NotAllowedError") throw new Error("Camera permission was denied. Allow the camera in your browser and try again.");
    if (err.name === "NotFoundError" || err.name === "OverconstrainedError") throw new Error("No camera was found.");
    throw new Error(`Could not open the camera: ${err.message}`);
  }
  video.srcObject = stream;
  await video.play();
  return stream;
}

export function stopCamera(video, stream) {
  if (stream) stream.getTracks().forEach((t) => t.stop());
  video.srcObject = null;
}

// Load MediaPipe and create a one-hand tracker. Returns { detect(video, timeMs) -> landmarks | null, close() }.
export async function createTracker() {
  let vision;
  try {
    vision = await import(`${MP_BASE}/vision_bundle.mjs`);
  } catch {
    throw new Error("Could not load the hand tracker (needs internet the first time).");
  }
  const fileset = await vision.FilesetResolver.forVisionTasks(`${MP_BASE}/wasm`);
  const options = (delegate) => ({
    baseOptions: { modelAssetPath: MODEL_URL, delegate },
    runningMode: "VIDEO",
    numHands: 1,
  });
  let landmarker;
  try {
    landmarker = await vision.HandLandmarker.createFromOptions(fileset, options("GPU"));
  } catch {
    landmarker = await vision.HandLandmarker.createFromOptions(fileset, options("CPU"));
  }
  let lastVideoTime = -1;
  return {
    detect(video, timeMs) {
      if (video.currentTime === lastVideoTime) return undefined; // no new frame yet
      lastVideoTime = video.currentTime;
      const result = landmarker.detectForVideo(video, timeMs);
      return result.landmarks && result.landmarks.length ? result.landmarks[0] : null;
    },
    close() { landmarker.close(); },
  };
}
