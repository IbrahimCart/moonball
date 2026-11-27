// Electron smoke script: push a fake controller's left stick at odd angles (not multiples of 45°)
// with a fixed camera, and report the direction the player actually moved. Writes into #info.
// Not a unit test.
(() => {
  const g = window.__streetball;
  g.input.active = false;
  g.startMode('freestyle'); // skip the main menu
  g.setView(1); // fixed broadcast camera looking down the court (-z), so "up" = toward the hoop
  const axes = [0, 0, 0, 0];
  const fake = { id: 'fake', index: 0, connected: true, mapping: 'standard', get axes() { return axes.slice(); }, buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  navigator.getGamepads = () => [fake];
  const angles = [10, 30, 60, 100, 160, 200, 250, 290, 340]; // degrees clockwise from stick-up
  const log = [];
  let i = 0;
  const next = () => {
    if (i >= angles.length) {
      axes[0] = axes[1] = 0;
      document.getElementById('info').textContent = log.join(' ');
      return;
    }
    const a = angles[i++];
    g.player.placeAt(0, 2.5);
    const r = (a * Math.PI) / 180;
    axes[0] = Math.sin(r); // right
    axes[1] = -Math.cos(r); // up is negative
    const start = { x: g.player.pos.x, z: g.player.pos.z };
    setTimeout(() => {
      const dx = g.player.pos.x - start.x;
      const dz = g.player.pos.z - start.z;
      let got = (Math.atan2(dx, -dz) * 180) / Math.PI; // clockwise from -z
      if (got < 0) got += 360;
      log.push(`${a}°→${got.toFixed(0)}°`);
      next();
    }, 250);
  };
  next();
  return 1;
})();
