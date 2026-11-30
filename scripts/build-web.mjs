// Builds a self-contained web version of the game into web/ (for itch.io, Netlify, Cloudflare
// Pages or any static host). No packages needed: it copies index.html, src/ and the few Three.js
// files the game uses into web/vendor/three/, points the import map at them, and recomputes the
// CSP hash of the import map so the page still loads under the same strict policy.
//
// Usage: npm run build:web   (then `npm run serve:web` to try it at http://localhost:8001/)
// It only adds or overwrites files inside web/; it never deletes anything.
import { readFile, writeFile, mkdir, cp, readdir, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'web');

// Three.js files the game imports (see `from 'three'` and 'three/addons/...' in src/)
const THREE_FILES = [
  'build/three.module.js',
  'build/three.core.js', // imported by three.module.js
  'examples/jsm/controls/OrbitControls.js',
  'examples/jsm/utils/BufferGeometryUtils.js',
  'LICENSE',
];
// MediaPipe hand tracking (hand mode): the JS bundle and its WebAssembly. Only the SIMD build is
// copied (every current desktop browser supports it); without SIMD, hand mode reports an error.
const MEDIAPIPE_FILES = ['vision_bundle.mjs', 'wasm/vision_wasm_internal.js', 'wasm/vision_wasm_internal.wasm', 'package.json'];
// files in src/ that the web build does not need
const SKIP_SRC = new Set(['three.js']); // unused step-1 leftover that points into node_modules

async function copyFile(from, to) {
  await mkdir(dirname(to), { recursive: true });
  await cp(from, to, { force: true });
}

async function copyDir(from, to, skip = new Set()) {
  let count = 0;
  for (const name of await readdir(from)) {
    if (skip.has(name)) continue;
    const src = join(from, name);
    const dst = join(to, name);
    if ((await stat(src)).isDirectory()) count += await copyDir(src, dst);
    else {
      await copyFile(src, dst);
      count++;
    }
  }
  return count;
}

const sha256 = (text) => createHash('sha256').update(text, 'utf8').digest('base64');

async function main() {
  await mkdir(out, { recursive: true });

  // 1. game code
  const srcCount = await copyDir(join(root, 'src'), join(out, 'src'), SKIP_SRC);

  // 2. Three.js (only what's used)
  const threeRoot = join(root, 'node_modules', 'three');
  for (const f of THREE_FILES) await copyFile(join(threeRoot, f), join(out, 'vendor', 'three', f));
  const threeVersion = JSON.parse(await readFile(join(threeRoot, 'package.json'), 'utf8')).version;

  // 2b. MediaPipe (hand mode) and the hand model the game loads from vendor/mediapipe/
  const mpRoot = join(root, 'node_modules', '@mediapipe', 'tasks-vision');
  for (const f of MEDIAPIPE_FILES) await copyFile(join(mpRoot, f), join(out, 'vendor', 'mediapipe', 'tasks-vision', f));
  await copyFile(join(root, 'vendor', 'mediapipe', 'hand_landmarker.task'), join(out, 'vendor', 'mediapipe', 'hand_landmarker.task'));
  await copyFile(join(root, 'vendor', 'mediapipe', 'NOTICE.md'), join(out, 'vendor', 'mediapipe', 'NOTICE.md'));

  // 3. index.html with the import map pointed at vendor/ and its CSP hash recomputed
  let html = await readFile(join(root, 'index.html'), 'utf8');
  const mapRe = /<script type="importmap">([\s\S]*?)<\/script>/;
  const m = html.match(mapRe);
  if (!m) throw new Error('import map not found in index.html');
  const oldMap = m[1];
  if (!html.includes(`'sha256-${sha256(oldMap)}'`)) {
    throw new Error('index.html CSP hash does not match its import map; fix index.html first');
  }
  const newMap = JSON.stringify({
    imports: {
      three: './vendor/three/build/three.module.js',
      'three/addons/': './vendor/three/examples/jsm/',
      '@mediapipe/tasks-vision': './vendor/mediapipe/tasks-vision/vision_bundle.mjs',
    },
  });
  html = html.replace(mapRe, `<script type="importmap">${newMap}</script>`);
  html = html.replace(`'sha256-${sha256(oldMap)}'`, `'sha256-${sha256(newMap)}'`);
  await writeFile(join(out, 'index.html'), html, 'utf8');

  // 4. sizes
  let bytes = 0;
  const walk = async (d) => {
    for (const n of await readdir(d)) {
      const p = join(d, n);
      const s = await stat(p);
      if (s.isDirectory()) await walk(p);
      else bytes += s.size;
    }
  };
  await walk(out);
  console.log(`web build: ${relative(root, out)}/ - ${srcCount} game files, Three.js ${threeVersion}, ${(bytes / 1e6).toFixed(2)} MB total`);
}

main().catch((e) => {
  console.error(`web build failed: ${e.message}`);
  process.exit(1);
});
