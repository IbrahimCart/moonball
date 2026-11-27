// Electron smoke script: hold D (right) and then S (back) with the follow camera, and report the
// player's facing vs. the direction it is moving. Not a unit test.
(() => {
  const g = window.__streetball;
  const inp = g.input;
  inp.active = true;
  g.player.placeAt(0, 2.5);
  const deg = (r) => Math.round((r * 180) / Math.PI);
  const sample = (label) => {
    const p = g.player;
    const move = Math.atan2(p.vel.x, p.vel.z);
    const speed = Math.hypot(p.vel.x, p.vel.z);
    return `${label}: facing=${deg(Math.atan2(Math.sin(p.facing), Math.cos(p.facing)))} moving=${deg(move)} speed=${speed.toFixed(1)}`;
  };
  const log = [];
  inp.right = 1;
  setTimeout(() => log.push(sample('D')), 900);
  setTimeout(() => {
    inp.right = 0;
    inp.forward = -1;
  }, 1000);
  setTimeout(() => log.push(sample('S')), 1900);
  setTimeout(() => {
    inp.forward = 0;
    inp.right = -1;
  }, 2000);
  setTimeout(() => {
    log.push(sample('A'));
    document.getElementById('info').textContent = log.join('; ');
  }, 2800);
  return 1;
})();
