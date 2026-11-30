// Electron smoke script for hand mode, WITHOUT the camera:
//  1. load MediaPipe + the hand model from the game's own files (offline) and run it on a blank
//     canvas (expect 0 hands, no errors), timing one detection;
//  2. drive the player with FAKE hand landmarks through the real hand-input path:
//     left hand up = run forward, right-hand pinch then open = shot, right-hand swipe = dribble move,
//     right-hand fist (without the ball) = ball-machine pass.
// Writes results into #info. Not a unit test.
(async () => {
  const g = window.__streetball;
  g.input.active = false; // use the real input path (keyboard + controller + hands)
  g.startMode('freestyle');
  const p = g.player;
  const log = [];
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // ---- 1. MediaPipe loads and runs offline ----
  try {
    const t0 = performance.now();
    const tracker = await g.hands.loadTracker();
    const loadMs = performance.now() - t0;
    const c = document.createElement('canvas');
    c.width = 640;
    c.height = 480;
    const cx = c.getContext('2d');
    cx.fillStyle = '#888';
    cx.fillRect(0, 0, 640, 480);
    let found = 0;
    const times = [];
    for (let i = 0; i < 30; i++) {
      const t = performance.now();
      found = tracker.detect(c, performance.now()).length;
      times.push(performance.now() - t);
      await wait(5);
    }
    const steady = times.slice(5).sort((a, b) => a - b);
    log.push(`mediapipe: loaded in ${Math.round(loadMs)} ms (${tracker.delegate}), blank image -> ${found} hands, first detection ${times[0].toFixed(0)} ms (warm-up), then median ${steady[12].toFixed(1)} ms`);
  } catch (e) {
    log.push(`mediapipe FAILED: ${e.message}`);
  }

  // ---- 2. fake hands drive the game ----
  // fake 21-point hand in raw camera coords; pose: open | pinch | fist (same shape as the unit tests)
  function fakeHand(cx, cy, pose = 'open', s = 0.08) {
    const mcp = { 5: [-0.3, -0.95], 9: [0, -1], 13: [0.28, -0.95], 17: [0.52, -0.85] };
    const pts = new Array(21);
    pts[0] = [0, 0];
    pts[1] = [-0.35, -0.25];
    pts[2] = [-0.55, -0.45];
    pts[3] = [-0.72, -0.6];
    pts[4] = [-0.85, -0.75];
    for (const m of [5, 9, 13, 17]) {
      const [x, y] = mcp[m];
      pts[m] = [x, y];
      if (pose === 'fist') {
        pts[m + 1] = [x, y - 0.3];
        pts[m + 2] = [x, y - 0.15];
        pts[m + 3] = [x, y + 0.1];
      } else {
        pts[m + 1] = [x, y - 0.45];
        pts[m + 2] = [x, y - 0.75];
        pts[m + 3] = [x, y - 1.0];
      }
    }
    if (pose === 'pinch') pts[4] = [pts[8][0] + 0.05, pts[8][1] + 0.05];
    const ids = [0, 5, 9, 13, 17];
    const ox = ids.reduce((a, i) => a + pts[i][0], 0) / 5;
    const oy = ids.reduce((a, i) => a + pts[i][1], 0) / 5;
    return pts.map(([x, y]) => ({ x: cx + (x - ox) * s, y: cy + (y - oy) * s, z: 0 }));
  }
  const raw = (mx) => 1 - mx; // mirrored x -> raw camera x
  // feed a pose at ~30 camera fps for `ms`
  const hold = async (handsFn, ms) => {
    const end = performance.now() + ms;
    while (performance.now() < end) {
      g.hands.feed(handsFn(), 1 / 30);
      await wait(33);
    }
  };
  const L = (y = 0.55) => fakeHand(raw(0.27), y); // default centre is (0.27, 0.55)
  const R = (pose = 'open', x = 0.6, y = 0.5) => fakeHand(raw(x), y, pose);

  p.placeAt(0, 4, Math.PI);
  await hold(() => [L(), R()], 300);
  const z0 = p.pos.z;
  await hold(() => [L(0.55 - 0.11), R()], 700); // left hand up one radius = run forward
  log.push(`left hand up: moved ${(z0 - p.pos.z).toFixed(2)} m toward the hoop`);
  await hold(() => [L(), R()], 500); // back to centre: stop

  // swipe: right hand (resting at 0.6) flies to the right at about 2 picture widths per second
  let moveSeen = null;
  for (let i = 1; i <= 5; i++) {
    g.hands.feed([L(), R('open', 0.6 + i * 0.07)], 1 / 30);
    await wait(33);
    moveSeen = moveSeen || (p.move && p.move.kind);
  }
  await wait(60);
  moveSeen = moveSeen || (p.move && p.move.kind);
  log.push(`swipe right with the ball in the right hand: move=${moveSeen} (expected inout)`);
  await hold(() => [L(), R()], 900);

  // shot: pinch, hold ~0.65 s, open
  const attempts0 = g.stats().attempts;
  await hold(() => [L(), R('pinch')], 300);
  const charging = p.charging;
  await hold(() => [L(), R('pinch')], 330);
  await hold(() => [L(), R('open')], 200);
  log.push(`pinch: charging=${charging}; open: shots ${attempts0}->${g.stats().attempts}, grade=${p.lastShot && p.lastShot.grade}, hasBall=${p.hasBall}`);
  await wait(2200);

  // fist without the ball = machine pass
  if (p.hasBall) log.push('(still had the ball, fist test skipped)');
  else {
    p.placeAt(-2, 3, Math.PI);
    await hold(() => [L(), R('fist')], 400);
    await hold(() => [L(), R()], 1200);
    log.push(`fist: machine pass caught=${p.hasBall}`);
  }
  document.getElementById('info').textContent = log.join('; ');
})();
1;
