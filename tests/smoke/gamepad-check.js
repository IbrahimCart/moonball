// Electron smoke script: pretend an Xbox controller is plugged in (replaces navigator.getGamepads
// with a fake one) and drive the real input path with it: left stick moves, LB crossover,
// right-stick flick behind the back, then hold and release X to shoot. Writes results into #info.
// This checks the game's controller code, not a real controller. Not a unit test.
(() => {
  const g = window.__streetball;
  g.input.active = false; // use the real keyboard/controller path
  g.startMode('freestyle'); // skip the main menu
  g.player.placeAt(0, 2.5);
  const axes = [0, 0, 0, 0];
  const down = new Set();
  const fake = {
    id: 'Fake Xbox controller (smoke test)',
    index: 0,
    connected: true,
    mapping: 'standard',
    get axes() {
      return axes.slice();
    },
    get buttons() {
      return Array.from({ length: 17 }, (_, i) => ({ pressed: down.has(i), value: down.has(i) ? 1 : 0 }));
    },
  };
  navigator.getGamepads = () => [fake, null, null, null];
  const log = [];
  const p = g.player;
  const startZ = p.pos.z;
  axes[1] = -1; // left stick up = forward
  setTimeout(() => {
    axes[1] = 0;
    log.push(`stick up moved ${(startZ - p.pos.z).toFixed(2)}m toward hoop`);
    down.add(4); // LB
  }, 600);
  setTimeout(() => down.delete(4), 700);
  setTimeout(() => {
    log.push(`after LB hand=${p.hand}`);
    axes[2] = 0.1;
    axes[3] = 0.95; // flick right stick down
  }, 1400);
  setTimeout(() => (axes[3] = 0), 1500);
  setTimeout(() => {
    log.push(`after flick-down hand=${p.hand}`);
    down.add(2); // X
  }, 2200);
  setTimeout(() => {
    log.push(`holding X charging=${p.charging}`);
  }, 2500);
  setTimeout(() => down.delete(2), 2850);
  setTimeout(() => {
    const s = g.stats();
    log.push(`released X: attempts=${s.attempts} hasBall=${p.hasBall} grade=${p.lastShot?.grade}`);
    document.getElementById('info').textContent = log.join('; ');
  }, 3100);
  return 1;
})();
