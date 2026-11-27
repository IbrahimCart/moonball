// Electron smoke script: walk to a spot, take a perfect shot, collect the rebound, take an early one.
// Writes the result into the HUD so the smoke run prints it. Not a unit test.
(() => {
  const g = window.__streetball;
  const inp = g.input;
  const log = [];
  const tap = (key) => {
    inp[key] = true;
    requestAnimationFrame(() => requestAnimationFrame(() => (inp[key] = false)));
  };
  const at = (ms, fn) => setTimeout(fn, ms);
  inp.active = true;
  // shot 1: perfect from where we stand (top of the key, ~7.9 m: a three)
  at(100, () => tap('shootDown'));
  at(100 + 656, () => tap('shootUp'));
  at(2600, () => log.push({ after: 'shot1', ...g.stats(), hasBall: g.player.hasBall }));
  // teleport player onto the ball to grab the rebound, then shoot early from there
  at(2700, () => g.player.placeAt(g.ball.p.x, g.ball.p.z));
  at(3000, () => log.push({ pickedUp: g.player.hasBall }));
  at(3200, () => g.player.placeAt(0, -1.5));
  at(3400, () => tap('shootDown'));
  at(3400 + 250, () => tap('shootUp')); // meter ~0.31: very early
  at(5800, () => {
    log.push({ after: 'shot2', ...g.stats() });
    document.getElementById('info').textContent = JSON.stringify(log);
  });
  return 1;
})();
