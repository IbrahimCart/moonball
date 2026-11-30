// Electron smoke script: trigger a dribble move with a right-stick flick (worked out from the move
// you want) so the screenshot lands mid-move. Set before running:
//   window.STREETBALL_MOVE = 'hesi' | 'inout' | 'cross' | 'spin' | 'btb' | 'legs'
//   window.STREETBALL_MOVE_DELAY (ms until the flick), window.STREETBALL_MOVE_FACING (radians)
// Uses the tracking side camera. Reports the move the game actually picked. Not a unit test.
(() => {
  const g = window.__streetball;
  const inp = g.input;
  inp.active = true;
  g.player.faceRim = false; // keep the pose's facing for the screenshot
  const facing = window.STREETBALL_MOVE_FACING ?? 0;
  g.player.placeAt(0, 3, facing);
  g.trackCamera(window.STREETBALL_CAM || [0, 1.3, 4.6]);
  const kind = window.STREETBALL_MOVE || 'hesi';
  const delay = Number(window.STREETBALL_MOVE_DELAY) || 2800;
  // player-relative flick angle for each move with the ball in the right hand (0 = ahead, + = right)
  const ANGLE = { hesi: 0, inout: 90, cross: -90, spin: 135, btb: -135, legs: 180 };
  setTimeout(() => {
    const p = g.player;
    const r = (ANGLE[kind] * Math.PI) / 180;
    const rl = Math.sin(r) * p.hand; // mirror for the left hand
    const fl = Math.cos(r);
    // player frame -> world (facing f: forward = (sin f, cos f), right = (-cos f, sin f))
    const wx = fl * Math.sin(p.facing) - rl * Math.cos(p.facing);
    const wz = fl * Math.cos(p.facing) + rl * Math.sin(p.facing);
    // world -> camera-relative (tracking camera looks down -z: forward = -z, right = +x)
    inp.flick = { right: wx, forward: -wz };
    requestAnimationFrame(() => requestAnimationFrame(() => (inp.flick = null)));
    setTimeout(() => {
      document.getElementById('info').textContent = `asked for ${kind}, game picked ${p.move ? p.move.kind : 'none'}`;
    }, 40);
  }, delay);
  return 1;
})();
