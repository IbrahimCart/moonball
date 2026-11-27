// Electron smoke script: (1) jog while dribbling and measure how far the ball strays sideways from
// the dribbling hand; (2) shoot the ball away, press the ball-machine button, and check the pass
// reaches the player and is caught; (3) press it again while holding the ball (should do nothing).
// Writes results into #info. Not a unit test.
(() => {
  const g = window.__streetball;
  const inp = g.input;
  inp.active = true; // also skips the menu into Freestyle
  const p = g.player;
  p.placeAt(-3, 3, Math.PI / 2);
  const log = [];
  const hand = { x: 0, y: 0, z: 0 };
  let maxOff = 0;
  let samples = 0;
  inp.right = 1; // jog right (camera-relative)
  const iv = setInterval(() => {
    if (!p.hasBall || p.move) return;
    const h = p.hand > 0 ? p.rig.armR.hand : p.rig.armL.hand;
    const v = h.getWorldPosition(h.position.clone());
    hand.x = v.x;
    hand.z = v.z;
    // horizontal offset between ball and hand, minus the deliberate running lead
    const off = Math.hypot(g.ball.p.x - hand.x, g.ball.p.z - hand.z);
    // near the top of the bounce the ball should sit right under the palm
    if (g.ball.p.y > v.y - 0.3) {
      maxOff = Math.max(maxOff, off);
      samples++;
    }
  }, 10);
  setTimeout(() => {
    clearInterval(iv);
    inp.right = 0;
    log.push(`jog: ball-to-hand near the top, max ${maxOff.toFixed(3)} m over ${samples} samples`);
    // throw the ball away with an early shot
    inp.shootDown = true;
  }, 1500);
  setTimeout(() => (inp.shootDown = false), 1530);
  setTimeout(() => (inp.shootUp = true), 1750);
  setTimeout(() => (inp.shootUp = false), 1780);
  setTimeout(() => {
    log.push(`after shot hasBall=${p.hasBall}`);
    p.placeAt(-2, 4, Math.PI);
    inp.pass = true;
  }, 3200);
  setTimeout(() => (inp.pass = false), 3230);
  setTimeout(() => {
    const d = Math.hypot(g.ball.p.x - p.pos.x, g.ball.p.z - p.pos.z);
    log.push(`machine pass: hasBall=${p.hasBall} ball ${d.toFixed(2)} m from player`);
    // pressing again while holding the ball must not fire another
    const before = { ...g.ball.p };
    inp.pass = true;
    setTimeout(() => {
      inp.pass = false;
      log.push(`second press while holding: still hasBall=${p.hasBall}`);
      document.getElementById('info').textContent = log.join('; ');
    }, 60);
  }, 4600);
  return 1;
})();
