// Electron smoke script: jog right along the arc for a bit, then start charging a shot so the
// screenshot shows the shot meter and the wind-up pose. Not a unit test.
(() => {
  const g = window.__streetball;
  const inp = g.input;
  inp.active = true;
  g.player.placeAt(-3, 1.5);
  inp.right = 1;
  setTimeout(() => {
    inp.right = 0;
  }, 1400);
  setTimeout(() => {
    inp.shootDown = true;
    requestAnimationFrame(() => requestAnimationFrame(() => (inp.shootDown = false)));
  }, 2450);
  return 1;
})();
