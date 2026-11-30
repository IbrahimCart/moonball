# Third-party files: MediaPipe

Hand mode uses Google's MediaPipe Hand Landmarker. It runs entirely on this computer; nothing is
sent anywhere.

- **Library:** `@mediapipe/tasks-vision` 0.10.14 (npm, Apache License 2.0, https://github.com/google-ai-edge/mediapipe).
  Installed in `node_modules/`; the web build copies the files it needs into `web/vendor/mediapipe/tasks-vision/`.
- **Model:** `hand_landmarker.task` (float16, version 1), 7,819,105 bytes, SHA-256
  `FBC2A30080C3C557093B5DDFC334698132EB341044CCEE322CCF8BCF3607CDE1`, downloaded once on 2026-11-29 from
  `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`.
  Published by Google under the Apache License 2.0 (see the MediaPipe Hand Landmarker model card).

The camera/hand-tracking code is adapted from the owner's earlier project *Air Orchestra*
(`reference/hands.js`, `reference/gestures.js`).
