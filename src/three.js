// Single place that loads the locally installed Three.js (no CDN).
// Works both in Electron (app://game/) and in Chrome via `py -m http.server 8000` from the project root.
export * from '../node_modules/three/build/three.module.js';
