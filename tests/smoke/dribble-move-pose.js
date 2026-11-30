// Electron smoke script: start a dribble move so the screenshot lands mid-move. Set window
// variables before running: STREETBALL_MOVE ('crossover' or 'behindBack'), and use the side
// camera view so the arms are visible. Not a unit test.
(() => {
  const g = window.__streetball;
  const inp = g.input;
  inp.active = true;
  g.player.faceRim = false; // keep the pose's facing for the screenshot
  // default: facing +x, side-on to the broadcast camera; STREETBALL_MOVE_FACING=0 faces the camera
  const facing = window.STREETBALL_MOVE_FACING ?? Math.PI / 2;
  g.player.placeAt(0, 1.5, facing);
  g.setView(1);
  const key = window.STREETBALL_MOVE || 'crossover';
  const delay = Number(window.STREETBALL_MOVE_DELAY) || 2800;
  setTimeout(() => {
    inp[key] = true;
    requestAnimationFrame(() => requestAnimationFrame(() => (inp[key] = false)));
  }, delay);
  return 1;
})();
