// Electron smoke script (run via STREETBALL_SMOKE_JS): take a perfectly timed shot so the
// screenshot (taken ~3 s after this runs) catches the ball in the air. Not a unit test.
(() => {
  const g = window.__streetball;
  const inp = g.input;
  const tap = (key) => {
    inp[key] = true;
    requestAnimationFrame(() => requestAnimationFrame(() => (inp[key] = false)));
  };
  inp.active = true;
  setTimeout(() => tap('shootDown'), 1900);
  setTimeout(() => tap('shootUp'), 1900 + 0.82 * 800); // METER.sweet * fillTime
  setTimeout(() => {
    document.getElementById('info').textContent = JSON.stringify(g.stats());
  }, 2950);
  return 1;
})();
